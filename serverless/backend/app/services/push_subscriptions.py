"""Administración de suscripciones Web Push (función de cuentas).

No importa bibliotecas de envío: la función de cuentas solo guarda y borra
suscripciones, y entrega la clave pública. El envío vive en el emisor.
"""

from datetime import UTC, datetime
from uuid import UUID, uuid4

from sqlalchemy import insert, select, update
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from app.core.config import settings
from app.db.retry import run_transaction_with_retry
from app.db.schema import metadata
from app.db.session import engine
from app.extensions import PUSH_SUBSCRIPTIONS

push_subscriptions = metadata.tables[PUSH_SUBSCRIPTIONS]


class PushStoreError(Exception):
    """A push subscription could not be persisted or queried."""


def register_subscription(*, user_id: UUID, endpoint: str, p256dh: str, auth: str) -> None:
    """Guardar la suscripción de la sesión, o actualizarla si el endpoint ya existe.

    La transacción es corta e idempotente, así que se puede reintentar ante un
    conflicto de concurrencia optimista de DSQL (SQLSTATE 40001). Si dos
    registros del mismo endpoint compiten, el índice único rechaza el segundo
    INSERT; se repite una vez y entonces encuentra la fila y la actualiza.
    """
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
        try:
            run_transaction_with_retry(engine, persist)
        except IntegrityError:
            run_transaction_with_retry(engine, persist)
    except SQLAlchemyError as error:
        raise PushStoreError from error


def remove_subscription(*, user_id: UUID, endpoint: str) -> None:
    """Borrar la suscripción solo si pertenece a la sesión que lo pide."""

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
    return settings.vapid_public_key or None
