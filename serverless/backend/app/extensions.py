"""Extensiones del grupo: la tabla de suscripciones Web Push.

Registrar tablas no crea endpoints ni implementa un emisor. Evitar importar
Pillow o bibliotecas Web Push aquí: este módulo lo usan las funciones HTTP.
"""

from sqlalchemy import Column, DateTime, Index, String, Table, Uuid

PUSH_SUBSCRIPTIONS = "push_subscriptions"


def register_tables(metadata) -> None:
    """Agregar Table(..., metadata, ...) de suscripciones y extensiones propias.

    Se llama al construir los modelos compartidos, sin conectarse a la BD.
    La tabla es la misma de las entregas 2 y 3 (migración 0006 del monolito).
    El mantenimiento la crea con IF NOT EXISTS y sus índices con
    CREATE INDEX ASYNC, así que una actualización la agrega sin tocar datos.
    """
    table = Table(
        PUSH_SUBSCRIPTIONS,
        metadata,
        Column("id", Uuid(as_uuid=True), primary_key=True),
        # Aurora DSQL no admite claves foráneas; el servicio toma el usuario
        # de la sesión autenticada, nunca de un identificador enviado por el cliente.
        Column("user_id", Uuid(as_uuid=True), nullable=False),
        # Un endpoint identifica una instalación del navegador y es único:
        # registrarlo de nuevo actualiza la misma fila (operación idempotente).
        Column("endpoint", String(1024), nullable=False),
        Column("p256dh", String(255), nullable=False),
        Column("auth", String(255), nullable=False),
        Column("created_at", DateTime(timezone=True), nullable=False),
        Column("updated_at", DateTime(timezone=True), nullable=False),
    )
    Index("uq_push_subscriptions_endpoint", table.c.endpoint, unique=True)
    Index("ix_push_subscriptions_user_id", table.c.user_id)


def migrate_schema(engine) -> None:
    """Aplicar cambios aditivos explícitos, sólo desde mantenimiento local.

    Una DDL por transacción y cambios idempotentes. Este hook NO interpreta
    diferencias de columnas ni las aplica automáticamente. No borrar tablas,
    reinicializar registros o sobrescribir las suscripciones existentes.

    La tabla de suscripciones es nueva y la crea prepare_schema; no hay
    columnas existentes que modificar.
    """
