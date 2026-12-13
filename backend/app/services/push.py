import json
import logging
from datetime import UTC, datetime
from uuid import UUID, uuid4

from pywebpush import WebPushException, webpush
from requests import RequestException
from sqlalchemy import insert, or_, select, update
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import settings
from app.db.retry import run_transaction_with_retry
from app.db.schema import photos, push_subscriptions
from app.db.session import engine
from app.services.notifications import ActivityNotification

logger = logging.getLogger(__name__)

# A push service reports a subscription as permanently gone with one of these
# statuses; anything else (e.g. a transient 5xx) is left alone and can be
# retried the next time an activity is published.
SUBSCRIPTION_GONE_STATUSES = {404, 410}

# pywebpush defaults to TTL 0, which lets the push service drop the message
# when the device is idle or the app is closed. A notification about new
# activity stays relevant for a while, so the push service may hold it.
PUSH_TTL_SECONDS = 12 * 60 * 60
# Delivery runs inside the request that published the activity; a slow push
# service must not hang it.
PUSH_TIMEOUT_SECONDS = 10


class PushStoreError(Exception):
    """A push subscription could not be persisted or queried."""


def register_subscription(*, user_id: UUID, endpoint: str, p256dh: str, auth: str) -> None:
    timestamp = datetime.now(UTC)

    def persist(connection):
        existing_id = connection.scalar(
            select(push_subscriptions.c.id).where(push_subscriptions.c.endpoint == endpoint)
        )
        if existing_id:
            connection.execute(
                update(push_subscriptions)
                .where(push_subscriptions.c.id == existing_id)
                .values(user_id=user_id, p256dh=p256dh, auth=auth, updated_at=timestamp)
            )
        else:
            connection.execute(
                insert(push_subscriptions).values(
                    id=uuid4(),
                    user_id=user_id,
                    endpoint=endpoint,
                    p256dh=p256dh,
                    auth=auth,
                    created_at=timestamp,
                    updated_at=timestamp,
                )
            )

    try:
        run_transaction_with_retry(engine, persist)
    except SQLAlchemyError as error:
        raise PushStoreError from error


def remove_subscription(*, user_id: UUID, endpoint: str) -> None:
    def delete(connection):
        connection.execute(
            push_subscriptions.delete().where(
                push_subscriptions.c.user_id == user_id,
                push_subscriptions.c.endpoint == endpoint,
            )
        )

    try:
        run_transaction_with_retry(engine, delete)
    except SQLAlchemyError as error:
        raise PushStoreError from error


def get_public_key() -> str | None:
    return settings.vapid_public_key


def _delete_expired_subscription(subscription_id: UUID) -> None:
    def delete(connection):
        connection.execute(
            push_subscriptions.delete().where(push_subscriptions.c.id == subscription_id)
        )

    try:
        run_transaction_with_retry(engine, delete)
    except SQLAlchemyError:
        logger.exception("Could not remove an expired push subscription")


def _deliver(subscription: dict, payload: str) -> None:
    try:
        webpush(
            subscription_info={
                "endpoint": subscription["endpoint"],
                "keys": {"p256dh": subscription["p256dh"], "auth": subscription["auth"]},
            },
            data=payload,
            vapid_private_key=settings.vapid_private_key,
            vapid_claims={"sub": settings.vapid_subject},
            ttl=PUSH_TTL_SECONDS,
            timeout=PUSH_TIMEOUT_SECONDS,
            # Without it the push service uses normal priority, which may wait
            # for the device to wake up instead of waking it.
            headers={"Urgency": "high"},
        )
    except WebPushException as error:
        status_code = error.response.status_code if error.response is not None else None
        if status_code in SUBSCRIPTION_GONE_STATUSES:
            _delete_expired_subscription(subscription["id"])
        else:
            logger.warning("Push delivery failed with status %s", status_code)
    except RequestException as error:
        # A timeout or connection error is transient; the subscription is kept.
        logger.warning("Push delivery failed: %s", type(error).__name__)


ACTIVITY_TITLES = {
    "visit": "Nueva visita",
    "photo": "Nuevas fotos",
    "evaluation": "Nueva evaluación",
}


def _activity_url(connection, notification: ActivityNotification) -> str:
    """Route of the SPA that shows the notified activity.

    A photo published as part of a group arrives with the id of the group, not
    of a photo, so the first photo of the act stands for all of them.
    """
    if notification.type == "visit":
        return f"/visits/{notification.id}"
    if notification.type == "evaluation":
        return f"/evaluations/{notification.id}"
    if notification.type == "photo":
        first_photo_id = connection.scalar(
            select(photos.c.id)
            .where(or_(photos.c.id == notification.id, photos.c.upload_group == notification.id))
            .order_by(photos.c.created_at)
            .limit(1)
        )
        if first_photo_id:
            return f"/photos/{first_photo_id}"
    return f"/restaurants/{notification.restaurant_id}"


def send_activity_notification(notification: ActivityNotification) -> None:
    """Deliver one notification to every subscription of the recipients that
    the backend already resolved from the follow graph.

    This must never raise: the activity is already persisted by the time it
    is called, and a delivery failure must not undo it or block the response.
    """
    if not settings.vapid_private_key or not settings.vapid_public_key:
        return

    try:
        with engine.connect() as connection:
            subscriptions = (
                connection.execute(
                    select(push_subscriptions).where(
                        push_subscriptions.c.user_id.in_(notification.recipients)
                    )
                )
                .mappings()
                .all()
            )
            url = _activity_url(connection, notification) if subscriptions else None
    except SQLAlchemyError:
        logger.exception("Could not load push subscriptions to notify an activity")
        return

    if not subscriptions:
        return

    payload = json.dumps(
        {
            "title": ACTIVITY_TITLES.get(notification.type, "Nueva actividad"),
            "body": "Alguien a quien sigues publicó algo nuevo",
            "type": notification.type,
            "id": str(notification.id),
            "url": url,
        }
    )

    # One failing subscription must not keep the others from being notified.
    for subscription in subscriptions:
        try:
            _deliver(subscription, payload)
        except Exception as error:  # noqa: BLE001 - see the comment above the loop
            # Only the class of the error: its message and traceback carry the
            # subscription endpoint, which must never reach the logs.
            logger.warning(
                "Unexpected error delivering a push notification: %s", type(error).__name__
            )
