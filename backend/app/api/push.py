from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status

from app.api.dependencies import get_current_session, require_trusted_origin
from app.schemas.push import (
    PushSubscriptionDeleteRequest,
    PushSubscriptionLookupRequest,
    PushSubscriptionRequest,
    PushSubscriptionStatusResponse,
    VapidPublicKeyResponse,
)
from app.services import push as push_service
from app.services.auth import AuthenticatedSession

router = APIRouter(prefix="/push", tags=["push"])


@router.get("/public-key", response_model=VapidPublicKeyResponse)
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


# POST instead of GET so the subscription endpoint, which is sensitive, travels
# in the body and never ends up in a URL, proxy log or browser history.
@router.post(
    "/subscriptions/lookup",
    response_model=PushSubscriptionStatusResponse,
    dependencies=[Depends(require_trusted_origin)],
)
def lookup_subscription(
    body: PushSubscriptionLookupRequest,
    session: Annotated[AuthenticatedSession, Depends(get_current_session)],
) -> PushSubscriptionStatusResponse:
    try:
        active = push_service.is_subscription_registered(
            user_id=session.user_id, endpoint=body.endpoint
        )
    except push_service.PushStoreError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Push service unavailable",
        ) from error
    return PushSubscriptionStatusResponse(active=active)


@router.delete(
    "/subscriptions",
    status_code=status.HTTP_204_NO_CONTENT,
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
