from pydantic import BaseModel, Field


class PushSubscriptionKeys(BaseModel):
    p256dh: str = Field(min_length=1, max_length=255)
    auth: str = Field(min_length=1, max_length=255)


class PushSubscriptionRequest(BaseModel):
    endpoint: str = Field(min_length=1, max_length=1024)
    keys: PushSubscriptionKeys


class PushSubscriptionDeleteRequest(BaseModel):
    endpoint: str = Field(min_length=1, max_length=1024)


class PushSubscriptionLookupRequest(BaseModel):
    endpoint: str = Field(min_length=1, max_length=1024)


class PushSubscriptionStatusResponse(BaseModel):
    active: bool


class VapidPublicKeyResponse(BaseModel):
    public_key: str
