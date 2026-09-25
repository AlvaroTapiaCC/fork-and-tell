import json
import logging
from datetime import UTC, datetime
from uuid import UUID, uuid4

from pywebpush import WebPushException, webpush
from requests import RequestException
from sqlalchemy import insert, select, update
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import settings
from app.db.retry import run_transaction_with_retry
from app.db.schema import push_subscriptions
from app.db.session import engine

logger = logging.getLogger(__name__)

# A push service reports a subscription as permanently gone with one of these
# statuses; anything else (e.g. a transient 5xx) is left alone and can be
# retried the next time a review is created.
SUBSCRIPTION_GONE_STATUSES = {404, 410}

# pywebpush defaults to TTL 0, which lets the push service drop the message
# when the device is idle or briefly offline (e.g. Android Doze). A review
# notification stays relevant for a while, so the push service may hold it.
PUSH_TTL_SECONDS = 12 * 60 * 60
# Delivery runs inside the review request; a slow push service must not hang it.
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


def is_subscription_registered(*, user_id: UUID, endpoint: str) -> bool:
    try:
        with engine.connect() as connection:
            existing_id = connection.scalar(
                select(push_subscriptions.c.id).where(
                    push_subscriptions.c.user_id == user_id,
                    push_subscriptions.c.endpoint == endpoint,
                )
            )
    except SQLAlchemyError as error:
        raise PushStoreError from error
    return existing_id is not None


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
            # Without it the push service uses normal priority, which on
            # Android waits for the browser to wake up instead of waking it.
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


def notify_new_review(*, review_id: UUID, dish_name: str, author_id: UUID) -> None:
    """Notify every other user with an active subscription that a review was
    created. This must never raise: a review is already persisted by the time
    it is called, and a delivery failure to one or all subscribers must not
    undo that or block the response.
    """
    if not settings.vapid_private_key or not settings.vapid_public_key:
        return

    try:
        with engine.connect() as connection:
            subscriptions = (
                connection.execute(
                    select(push_subscriptions).where(push_subscriptions.c.user_id != author_id)
                )
                .mappings()
                .all()
            )
    except SQLAlchemyError:
        logger.exception("Could not load push subscriptions to notify a new review")
        return

    if not subscriptions:
        return

    payload = json.dumps(
        {
            "title": "Nueva reseña",
            "body": f"Se publicó una reseña de {dish_name}",
            "reviewId": str(review_id),
            "url": f"/reviews/{review_id}",
        }
    )

    for subscription in subscriptions:
        try:
            _deliver(subscription, payload)
        except Exception:
            logger.exception("Unexpected error delivering a push notification")
