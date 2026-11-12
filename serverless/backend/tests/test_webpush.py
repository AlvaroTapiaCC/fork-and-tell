"""Cifrado RFC 8291 y firma VAPID del emisor, contra la implementación de referencia."""

import base64
import json
import os
import urllib.error
from unittest.mock import patch

import http_ece
import pytest
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature

from app import webpush


def _b64(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode()


def _subscription():
    """Claves como las genera un navegador al suscribirse."""
    receiver = ec.generate_private_key(ec.SECP256R1())
    public = receiver.public_key().public_bytes(
        serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint
    )
    auth = os.urandom(16)
    return receiver, _b64(public), _b64(auth), auth


def test_encrypted_message_is_readable_by_the_reference_implementation():
    receiver, p256dh, auth_b64, auth = _subscription()
    payload = json.dumps({"title": "Nueva visita", "url": "/visits/1"}).encode()

    body = webpush.encrypt(payload, p256dh=p256dh, auth=auth_b64)

    decrypted = http_ece.decrypt(
        body, private_key=receiver, auth_secret=auth, version="aes128gcm"
    )
    assert decrypted == payload


def test_each_message_uses_a_fresh_salt_and_sender_key():
    _, p256dh, auth_b64, _ = _subscription()
    first = webpush.encrypt(b"hola", p256dh=p256dh, auth=auth_b64)
    second = webpush.encrypt(b"hola", p256dh=p256dh, auth=auth_b64)
    # Cabecera: sal (16) + rs (4) + idlen (1) + clave efímera (65).
    assert first[:16] != second[:16]
    assert first[21:86] != second[21:86]


def test_payload_over_the_record_size_is_rejected():
    _, p256dh, auth_b64, _ = _subscription()
    with pytest.raises(ValueError):
        webpush.encrypt(b"x" * (webpush.MAX_PLAINTEXT_BYTES + 1), p256dh=p256dh, auth=auth_b64)


def test_vapid_header_is_a_valid_es256_token_for_the_push_service_origin():
    private_value = os.urandom(32)
    key = webpush.load_vapid_private_key(_b64(private_value))

    header = webpush.vapid_authorization(
        "https://web.push.apple.com/abc/def",
        private_key=key,
        subject="mailto:equipo@example.com",
        now=1_000_000,
    )

    token_part, key_part = header.removeprefix("vapid ").split(", ")
    token = token_part.removeprefix("t=")
    encoded_header, encoded_claims, encoded_signature = token.split(".")
    claims = json.loads(webpush.b64url_decode(encoded_claims))
    assert claims == {
        "aud": "https://web.push.apple.com",
        "exp": 1_000_000 + webpush.VAPID_TOKEN_SECONDS,
        "sub": "mailto:equipo@example.com",
    }
    assert json.loads(webpush.b64url_decode(encoded_header))["alg"] == "ES256"

    signature = webpush.b64url_decode(encoded_signature)
    der = encode_dss_signature(
        int.from_bytes(signature[:32], "big"), int.from_bytes(signature[32:], "big")
    )
    public = ec.EllipticCurvePublicKey.from_encoded_point(
        ec.SECP256R1(), webpush.b64url_decode(key_part.removeprefix("k="))
    )
    # Lanza InvalidSignature si la firma no corresponde a la clave publicada.
    public.verify(der, f"{encoded_header}.{encoded_claims}".encode(), ec.ECDSA(hashes.SHA256()))
    assert public.public_numbers() == key.public_key().public_numbers()


def test_vapid_private_key_must_be_32_bytes():
    with pytest.raises(ValueError):
        webpush.load_vapid_private_key(_b64(b"short"))


class _Response:
    def __init__(self, status):
        self.status = status

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False


def _send(endpoint="https://push.example.com/sub/1", **kwargs):
    _, p256dh, auth_b64, _ = _subscription()
    return webpush.send(
        endpoint=endpoint,
        p256dh=kwargs.pop("p256dh", p256dh),
        auth=auth_b64,
        payload=b"{}",
        private_key=ec.generate_private_key(ec.SECP256R1()),
        subject="mailto:equipo@example.com",
        ttl=43200,
        **kwargs,
    )


def test_send_posts_an_encrypted_body_with_ttl_urgency_and_vapid_headers():
    with patch("urllib.request.urlopen", return_value=_Response(201)) as urlopen:
        result = _send(timeout=4)

    assert result.accepted and not result.gone
    request = urlopen.call_args.args[0]
    assert urlopen.call_args.kwargs["timeout"] == 4
    assert request.get_method() == "POST"
    headers = {name.lower(): value for name, value in request.header_items()}
    assert headers["ttl"] == "43200"
    assert headers["urgency"] == "high"
    assert headers["content-encoding"] == "aes128gcm"
    assert headers["authorization"].startswith("vapid t=")


@pytest.mark.parametrize("status", [404, 410])
def test_send_reports_a_gone_subscription(status):
    error = urllib.error.HTTPError("https://push.example.com", status, "Gone", {}, None)
    with patch("urllib.request.urlopen", side_effect=error):
        result = _send()
    assert result.gone and not result.accepted


def test_send_keeps_transient_failures_apart_from_gone_ones():
    error = urllib.error.HTTPError("https://push.example.com", 503, "Unavailable", {}, None)
    with patch("urllib.request.urlopen", side_effect=error):
        assert not _send().gone
    with patch("urllib.request.urlopen", side_effect=TimeoutError()):
        result = _send()
    assert result.status is None and not result.gone


def test_send_never_contacts_a_non_https_endpoint():
    with patch("urllib.request.urlopen") as urlopen:
        result = _send(endpoint="http://169.254.169.254/latest/meta-data")
    urlopen.assert_not_called()
    assert result.error == "InvalidEndpoint"


def test_send_reports_malformed_subscription_keys_without_raising():
    with patch("urllib.request.urlopen") as urlopen:
        result = _send(p256dh="no-es-una-clave")
    urlopen.assert_not_called()
    assert result.status is None and not result.accepted
