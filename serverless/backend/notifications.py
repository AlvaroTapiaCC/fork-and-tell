"""Función emisora Web Push del grupo (sin FastAPI, Mangum ni ruta pública).

La invocan de forma síncrona las funciones que producen actividades (dominio y
fotografías), después de confirmar la escritura en DSQL. VAPID_PRIVATE_KEY
pertenece exclusivamente a esta función. Todos los envíos concluyen antes de
retornar y los errores se tratan por suscripción (app/push_delivery.py).
"""

import logging
import os

from app.notification_event import NotificationEvent

# El runtime de Lambda deja el registro raíz en WARNING; el resumen de cada
# emisión (cantidades, sin datos de suscripciones) se registra en INFO.
logging.getLogger().setLevel(logging.INFO)
logger = logging.getLogger(__name__)


def handler(event, context):
    try:
        activity = NotificationEvent.from_payload(event)
    except ValueError:
        logger.warning("Rejected an invalid notification event")
        return {"status": "error", "reason": "invalid_event", "sent": 0}
    enabled = os.environ.get("NOTIFICATIONS_ENABLED", "false").lower() == "true"
    if not enabled:
        return {"status": "disabled", "recipients": len(activity.recipients), "sent": 0}

    # Importado aquí para que un evento inválido o el modo deshabilitado no
    # abran conexiones a DSQL.
    from app.push_delivery import deliver

    remaining = context.get_remaining_time_in_millis() / 1000 if context is not None else None
    return deliver(activity, remaining_seconds=remaining)
