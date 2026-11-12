"""Envío Web Push del emisor: cifrado RFC 8291 (aes128gcm) y VAPID RFC 8292.

En el monolito se usaba pywebpush, pero depende de http-ece, que solo se
publica como código fuente; el empaquetado de las Lambdas exige wheels para
Linux (--only-binary). Este módulo hace lo mismo con `cryptography` (con
wheels) y la biblioteca estándar, sin aiohttp ni requests en el emisor.

Solo lo importa la función emisora: la clave privada VAPID no existe en las
demás funciones.
"""

import base64
import hashlib
import hmac
import json
import os
import struct
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from urllib.parse import urlsplit

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

# Tamaño de registro declarado en la cabecera aes128gcm. El mensaje entra en
# un solo registro (el payload del grupo es de unos pocos cientos de bytes).
RECORD_SIZE = 4096
# Los push services aceptan como máximo 4096 bytes de cuerpo cifrado.
MAX_PLAINTEXT_BYTES = RECORD_SIZE - 16 - 1 - 86
# El JWT de VAPID no puede durar más de 24 horas (RFC 8292, sección 2).
VAPID_TOKEN_SECONDS = 12 * 60 * 60


def b64url_decode(value: str) -> bytes:
    value = value.strip()
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def b64url_encode(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode("ascii")


def _hkdf(salt: bytes, ikm: bytes, info: bytes, length: int) -> bytes:
    """HKDF-SHA256 (RFC 5869) para una salida de un solo bloque (<= 32 bytes)."""
    prk = hmac.new(salt, ikm, hashlib.sha256).digest()
    return hmac.new(prk, info + b"\x01", hashlib.sha256).digest()[:length]


def _public_bytes(key: ec.EllipticCurvePublicKey) -> bytes:
    return key.public_bytes(
        serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint
    )


def encrypt(
    plaintext: bytes,
    *,
    p256dh: str,
    auth: str,
    sender_key: ec.EllipticCurvePrivateKey | None = None,
    salt: bytes | None = None,
) -> bytes:
    """Cifrar un mensaje para una suscripción según RFC 8291 (aes128gcm).

    `p256dh` y `auth` son las claves de la suscripción en base64url.
    `sender_key` y `salt` solo se fijan en las pruebas; en producción cada
    mensaje usa un par efímero y una sal aleatoria nuevos.
    """
    if len(plaintext) > MAX_PLAINTEXT_BYTES:
        raise ValueError("Push payload is too large")
    receiver_public = b64url_decode(p256dh)
    auth_secret = b64url_decode(auth)
    receiver_key = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), receiver_public)
    sender_key = sender_key or ec.generate_private_key(ec.SECP256R1())
    sender_public = _public_bytes(sender_key.public_key())
    salt = salt or os.urandom(16)

    shared_secret = sender_key.exchange(ec.ECDH(), receiver_key)
    key_info = b"WebPush: info\x00" + receiver_public + sender_public
    ikm = _hkdf(auth_secret, shared_secret, key_info, 32)
    content_key = _hkdf(salt, ikm, b"Content-Encoding: aes128gcm\x00", 16)
    nonce = _hkdf(salt, ikm, b"Content-Encoding: nonce\x00", 12)

    # 0x02 marca el último (y único) registro, sin relleno adicional.
    ciphertext = AESGCM(content_key).encrypt(nonce, plaintext + b"\x02", None)
    header = salt + struct.pack("!IB", RECORD_SIZE, len(sender_public)) + sender_public
    return header + ciphertext


def load_vapid_private_key(value: str) -> ec.EllipticCurvePrivateKey:
    """Clave privada VAPID en base64url crudo (32 bytes), como la genera el grupo."""
    raw = b64url_decode(value)
    if len(raw) != 32:
        raise ValueError("VAPID private key must be 32 bytes in base64url")
    return ec.derive_private_key(int.from_bytes(raw, "big"), ec.SECP256R1())


def vapid_authorization(
    endpoint: str, *, private_key: ec.EllipticCurvePrivateKey, subject: str, now: float | None = None
) -> str:
    """Cabecera Authorization `vapid t=<JWT ES256>, k=<clave pública>` (RFC 8292)."""
    parts = urlsplit(endpoint)
    audience = f"{parts.scheme}://{parts.netloc}"
    issued = int(now if now is not None else time.time())
    header = b64url_encode(json.dumps({"typ": "JWT", "alg": "ES256"}).encode())
    claims = b64url_encode(
        json.dumps(
            {"aud": audience, "exp": issued + VAPID_TOKEN_SECONDS, "sub": subject},
            separators=(",", ":"),
        ).encode()
    )
    signing_input = f"{header}.{claims}".encode("ascii")
    r, s = decode_dss_signature(private_key.sign(signing_input, ec.ECDSA(hashes.SHA256())))
    signature = b64url_encode(r.to_bytes(32, "big") + s.to_bytes(32, "big"))
    public_key = b64url_encode(_public_bytes(private_key.public_key()))
    return f"vapid t={header}.{claims}.{signature}, k={public_key}"


@dataclass(frozen=True)
class PushResult:
    """Resultado de un envío. `status` es None si no hubo respuesta HTTP."""

    status: int | None
    error: str | None = None

    @property
    def accepted(self) -> bool:
        return self.status is not None and 200 <= self.status < 300

    @property
    def gone(self) -> bool:
        # 404 y 410: el push service informa que la suscripción ya no existe.
        return self.status in {404, 410}


def send(
    *,
    endpoint: str,
    p256dh: str,
    auth: str,
    payload: bytes,
    private_key: ec.EllipticCurvePrivateKey,
    subject: str,
    ttl: int,
    urgency: str = "high",
    timeout: float = 5.0,
) -> PushResult:
    """Cifrar y entregar un mensaje al push service. Nunca lanza por errores
    de red o del servicio: devuelve el estado para tratarlo por suscripción."""
    # El endpoint lo envió un navegador: solo se contacta un push service por
    # HTTPS, nunca otro esquema (file:, http: hacia la red interna, etc.).
    if urlsplit(endpoint).scheme != "https":
        return PushResult(status=None, error="InvalidEndpoint")
    try:
        body = encrypt(payload, p256dh=p256dh, auth=auth)
    except (ValueError, TypeError) as error:
        # Claves de la suscripción mal formadas: no se puede cifrar para ella.
        return PushResult(status=None, error=type(error).__name__)
    request = urllib.request.Request(
        endpoint,
        data=body,
        method="POST",
        headers={
            "Authorization": vapid_authorization(endpoint, private_key=private_key, subject=subject),
            "Content-Encoding": "aes128gcm",
            "Content-Type": "application/octet-stream",
            "TTL": str(ttl),
            "Urgency": urgency,
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return PushResult(status=response.status)
    except urllib.error.HTTPError as error:
        return PushResult(status=error.code, error="HTTPError")
    except (urllib.error.URLError, TimeoutError, OSError) as error:
        return PushResult(status=None, error=type(error).__name__)
