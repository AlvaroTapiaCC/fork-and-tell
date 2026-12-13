from pydantic import BaseModel, Field


class PushSubscriptionKeys(BaseModel):
    p256dh: str = Field(min_length=1, max_length=255)
    auth: str = Field(min_length=1, max_length=255)


class PushSubscriptionRequest(BaseModel):
    # Los push services publican sus endpoints por HTTPS; el emisor no
    # contacta otros esquemas.
    endpoint: str = Field(min_length=1, max_length=1024, pattern=r"^https://")
    keys: PushSubscriptionKeys


class PushSubscriptionDeleteRequest(BaseModel):
    endpoint: str = Field(min_length=1, max_length=1024)


class VapidPublicKeyResponse(BaseModel):
    public_key: str
