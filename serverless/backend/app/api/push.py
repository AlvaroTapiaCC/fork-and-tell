"""Endpoints de suscripciones Web Push del grupo (función de cuentas).

Mismo contrato que en las entregas 2 y 3 (backend/docs/api.md). La identidad
sale siempre de la cookie de sesión; el cliente no puede elegir el usuario.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status

from app.api.dependencies import get_current_session, require_trusted_origin
from app.schemas.push import (
    PushSubscriptionDeleteRequest,
    PushSubscriptionRequest,
    VapidPublicKeyResponse,
)
from app.services import push_subscriptions as push_service
from app.services.auth import AuthenticatedSession

router = APIRouter(prefix="/push", tags=["push"])


@router.get(
    "/public-key",
    response_model=VapidPublicKeyResponse,
    summary="Public VAPID key",
    responses={200: {"description": "The key the browser needs to subscribe to push."}},
)
def get_public_key():
    public_key = push_service.get_public_key()
    if not public_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Push notifications are not configured",
        )
    return VapidPublicKeyResponse(public_key=public_key)


@router.post(
    "/subscriptions",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Register a push subscription",
    responses={204: {"description": "Stored, or updated if the endpoint was already known."}},
    dependencies=[Depends(require_trusted_origin)],
)
def create_subscription(
    body: PushSubscriptionRequest,
    session: Annotated[AuthenticatedSession, Depends(get_current_session)],
) -> Response:
    try:
        push_service.register_subscription(
            user_id=session.user_id,
            endpoint=body.endpoint,
            p256dh=body.keys.p256dh,
            auth=body.keys.auth,
        )
    except push_service.PushStoreError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Push service unavailable",
        ) from error
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete(
    "/subscriptions",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remove a push subscription",
    responses={204: {"description": "Removed, or already absent for this session."}},
    dependencies=[Depends(require_trusted_origin)],
)
def delete_subscription(
    body: PushSubscriptionDeleteRequest,
    session: Annotated[AuthenticatedSession, Depends(get_current_session)],
) -> Response:
    try:
        push_service.remove_subscription(user_id=session.user_id, endpoint=body.endpoint)
    except push_service.PushStoreError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Push service unavailable",
        ) from error
    return Response(status_code=status.HTTP_204_NO_CONTENT)
