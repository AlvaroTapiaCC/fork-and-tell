"""Emisor Web Push del grupo, ejecutado solo en la función emisora.

Recibe los destinatarios que ya resolvió la base (usuarios, sin el autor y sin
repeticiones), busca sus suscripciones en DSQL, envía un aviso por instalación
y borra las suscripciones que el push service informa como inexistentes.

Todos los envíos terminan antes de retornar: el pool de hilos se cierra con
`with`, que espera a cada tarea. No quedan trabajos pendientes después de la
respuesta. Los hilos solo hacen HTTP; las consultas a DSQL quedan en el hilo
principal, porque el pool de conexiones tiene una sola conexión.
"""

import json
import logging
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit
from uuid import UUID

from sqlalchemy import or_, select
from sqlalchemy.exc import SQLAlchemyError

from app import webpush
from app.core.config import settings
from app.db.retry import run_transaction_with_retry
from app.db.schema import metadata, photos
from app.db.session import engine
from app.extensions import PUSH_SUBSCRIPTIONS
from app.notification_event import NotificationEvent

logger = logging.getLogger(__name__)
push_subscriptions = metadata.tables[PUSH_SUBSCRIPTIONS]

# Sin TTL el push service puede descartar el aviso si el dispositivo está
# inactivo o la app cerrada; una actividad nueva sigue siendo relevante un rato.
PUSH_TTL_SECONDS = 12 * 60 * 60
# Tope por envío. El emisor tiene 15 s (template.yaml) y el productor espera
# su respuesta; con envíos en paralelo, unos pocos segundos bastan.
PUSH_TIMEOUT_SECONDS = 5.0
# Margen para borrar suscripciones vencidas y responder antes del timeout.
SAFETY_MARGIN_SECONDS = 3.0
MAX_PARALLEL_SENDS = 8

ACTIVITY_TITLES = {
    "visit": "Nueva visita",
    "photo": "Nuevas fotos",
    "evaluation": "Nueva evaluación",
}


def _activity_url(connection, event: NotificationEvent) -> str:
    """Ruta de la SPA que muestra la actividad notificada.

    Una publicación de varias fotos llega con el identificador del grupo de
    carga, no de una foto: la primera foto del grupo representa a todas.
    """
    if event.type == "visit":
        return f"/visits/{event.id}"
    if event.type == "evaluation":
        return f"/evaluations/{event.id}"
    if event.type == "photo":
        activity_id = UUID(event.id)
        first_photo_id = connection.scalar(
            select(photos.c.id)
            .where(or_(photos.c.id == activity_id, photos.c.upload_group == activity_id))
            .order_by(photos.c.created_at)
            .limit(1)
        )
        if first_photo_id:
            return f"/photos/{first_photo_id}"
    return f"/restaurants/{event.restaurant_id}"


def _load(event: NotificationEvent):
    recipients = [UUID(identifier) for identifier in event.recipients]
    with engine.connect() as connection:
        rows = (
            connection.execute(
                select(
                    push_subscriptions.c.id,
                    push_subscriptions.c.endpoint,
                    push_subscriptions.c.p256dh,
                    push_subscriptions.c.auth,
                ).where(push_subscriptions.c.user_id.in_(recipients))
            )
            .mappings()
            .all()
        )
        url = _activity_url(connection, event) if rows else None
    return rows, url


def _remove(subscription_ids: list[UUID]) -> int:
    if not subscription_ids:
        return 0

    def delete(connection):
        connection.execute(
            push_subscriptions.delete().where(push_subscriptions.c.id.in_(subscription_ids))
        )

    try:
        run_transaction_with_retry(engine, delete)
    except SQLAlchemyError:
        logger.warning("Could not remove expired push subscriptions (%d)", len(subscription_ids))
        return 0
    return len(subscription_ids)


def deliver(event: NotificationEvent, *, remaining_seconds: float | None = None) -> dict:
    """Enviar el aviso de una actividad a todas las suscripciones de sus destinatarios.

    Devuelve solo cantidades: nunca endpoints, claves ni cuerpos de error.
    """
    if not settings.vapid_private_key or not settings.vapid_public_key or not settings.vapid_subject:
        logger.error("Web Push emitter enabled without VAPID configuration; nothing was sent")
        return {"status": "error", "reason": "vapid_not_configured", "sent": 0}
    try:
        private_key = webpush.load_vapid_private_key(settings.vapid_private_key)
    except ValueError:
        logger.error("VAPID_PRIVATE_KEY is not a valid base64url P-256 key; nothing was sent")
        return {"status": "error", "reason": "vapid_invalid", "sent": 0}

    if not event.recipients:
        return {"status": "ok", "subscriptions": 0, "sent": 0, "failed": 0, "removed": 0}
    try:
        subscriptions, url = _load(event)
    except SQLAlchemyError:
        logger.exception("Could not load push subscriptions for the recipients")
        return {"status": "error", "reason": "database", "sent": 0}
    if not subscriptions:
        return {"status": "ok", "subscriptions": 0, "sent": 0, "failed": 0, "removed": 0}

    payload = json.dumps(
        {
            "title": ACTIVITY_TITLES.get(event.type, "Nueva actividad"),
            "body": "Alguien a quien sigues publicó algo nuevo",
            "type": event.type,
            "id": event.id,
            "url": url,
        }
    ).encode("utf-8")
    timeout = PUSH_TIMEOUT_SECONDS
    if remaining_seconds is not None:
        timeout = max(1.0, min(timeout, remaining_seconds - SAFETY_MARGIN_SECONDS))

    def send(subscription):
        return webpush.send(
            endpoint=subscription["endpoint"],
            p256dh=subscription["p256dh"],
            auth=subscription["auth"],
            payload=payload,
            private_key=private_key,
            subject=settings.vapid_subject,
            ttl=PUSH_TTL_SECONDS,
            urgency="high",
            timeout=timeout,
        )

    # Un envío que falla no impide los demás: cada resultado se trata por separado.
    with ThreadPoolExecutor(max_workers=min(MAX_PARALLEL_SENDS, len(subscriptions))) as pool:
        results = list(pool.map(send, subscriptions))

    sent = failed = 0
    gone = []
    for subscription, result in zip(subscriptions, results, strict=True):
        if result.accepted:
            sent += 1
            continue
        failed += 1
        if result.gone:
            gone.append(subscription["id"])
        # Solo el host del push service y el estado: el endpoint completo
        # identifica la instalación y no debe quedar en los registros.
        logger.warning(
            "Push delivery failed: host=%s status=%s error=%s",
            urlsplit(subscription["endpoint"]).hostname,
            result.status,
            result.error,
        )
    removed = _remove(gone)
    logger.info(
        "Push delivery finished: type=%s subscriptions=%d sent=%d failed=%d removed=%d",
        event.type,
        len(subscriptions),
        sent,
        failed,
        removed,
    )
    return {
        "status": "ok",
        "subscriptions": len(subscriptions),
        "sent": sent,
        "failed": failed,
        "removed": removed,
    }
