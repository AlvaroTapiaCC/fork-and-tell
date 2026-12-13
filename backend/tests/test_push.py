import json
from datetime import UTC, datetime
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pywebpush import WebPushException
from requests import Timeout as RequestsTimeout
from sqlalchemy import create_engine, insert, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.pool import StaticPool

from app.api.dependencies import get_current_session
from app.db.schema import metadata, photos, push_subscriptions
from app.main import app
from app.services import push as push_service
from app.services.auth import AuthenticatedSession
from app.services.notifications import ActivityNotification


def sample_session(user_id=None) -> AuthenticatedSession:
    return AuthenticatedSession(
        id=uuid4(),
        user_id=user_id or uuid4(),
        email="demo@example.com",
        handle="@demo",
        name="Demo Fork & Tell",
        expires_at=datetime(2030, 1, 1, tzinfo=UTC),
    )


def memory_engine():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    metadata.create_all(engine)
    return engine


@pytest.fixture
def authenticated():
    session = sample_session()
    app.dependency_overrides[get_current_session] = lambda: session
    yield session
    app.dependency_overrides.clear()


def test_push_routes_require_authentication():
    client = TestClient(app)
    assert (
        client.post(
            "/api/v1/push/subscriptions",
            json={"endpoint": "https://push.example/x", "keys": {"p256dh": "a", "auth": "b"}},
        ).status_code
        == 401
    )
    assert (
        client.request(
            "DELETE",
            "/api/v1/push/subscriptions",
            json={"endpoint": "https://push.example/x"},
        ).status_code
        == 401
    )


def test_public_key_endpoint_reflects_configuration(monkeypatch):
    monkeypatch.setattr(push_service.settings, "vapid_public_key", None)
    assert TestClient(app).get("/api/v1/push/public-key").status_code == 503

    monkeypatch.setattr(push_service.settings, "vapid_public_key", "test-public-key")
    response = TestClient(app).get("/api/v1/push/public-key")
    assert response.status_code == 200
    assert response.json() == {"public_key": "test-public-key"}


def test_create_subscription_is_idempotent_per_endpoint(monkeypatch, authenticated):
    engine = memory_engine()
    monkeypatch.setattr(push_service, "engine", engine)
    client = TestClient(app)
    body = {
        "endpoint": "https://push.example/same-endpoint",
        "keys": {"p256dh": "key-1", "auth": "auth-1"},
    }

    first = client.post(
        "/api/v1/push/subscriptions", json=body, headers={"Origin": "http://testserver"}
    )
    assert first.status_code == 204

    body["keys"] = {"p256dh": "key-2", "auth": "auth-2"}
    second = client.post(
        "/api/v1/push/subscriptions", json=body, headers={"Origin": "http://testserver"}
    )
    assert second.status_code == 204

    with engine.connect() as connection:
        rows = connection.execute(select(push_subscriptions)).mappings().all()
    assert len(rows) == 1
    assert rows[0]["p256dh"] == "key-2"
    assert rows[0]["user_id"] == authenticated.user_id


def test_create_subscription_rejects_untrusted_origin(monkeypatch, authenticated):
    engine = memory_engine()
    monkeypatch.setattr(push_service, "engine", engine)
    response = TestClient(app).post(
        "/api/v1/push/subscriptions",
        json={"endpoint": "https://push.example/x", "keys": {"p256dh": "a", "auth": "b"}},
        headers={"Origin": "https://evil.example"},
    )
    assert response.status_code == 403


def test_delete_subscription_only_removes_the_caller_row(monkeypatch, authenticated):
    engine = memory_engine()
    monkeypatch.setattr(push_service, "engine", engine)
    other_user_id = uuid4()
    timestamp = datetime.now(UTC)
    with engine.begin() as connection:
        connection.execute(
            insert(push_subscriptions).values(
                id=uuid4(),
                user_id=authenticated.user_id,
                endpoint="https://push.example/mine",
                p256dh="a",
                auth="b",
                created_at=timestamp,
                updated_at=timestamp,
            )
        )
        connection.execute(
            insert(push_subscriptions).values(
                id=uuid4(),
                user_id=other_user_id,
                endpoint="https://push.example/not-mine",
                p256dh="a",
                auth="b",
                created_at=timestamp,
                updated_at=timestamp,
            )
        )

    client = TestClient(app)
    response = client.request(
        "DELETE",
        "/api/v1/push/subscriptions",
        json={"endpoint": "https://push.example/not-mine"},
        headers={"Origin": "http://testserver"},
    )
    assert response.status_code == 204
    with engine.connect() as connection:
        remaining = connection.execute(select(push_subscriptions.c.endpoint)).scalars().all()
    assert remaining == ["https://push.example/mine", "https://push.example/not-mine"]

    response = client.request(
        "DELETE",
        "/api/v1/push/subscriptions",
        json={"endpoint": "https://push.example/mine"},
        headers={"Origin": "http://testserver"},
    )
    assert response.status_code == 204
    with engine.connect() as connection:
        remaining = connection.execute(select(push_subscriptions.c.endpoint)).scalars().all()
    assert remaining == ["https://push.example/not-mine"]


def _insert_subscription(engine, *, user_id, endpoint):
    timestamp = datetime.now(UTC)
    with engine.begin() as connection:
        connection.execute(
            insert(push_subscriptions).values(
                id=uuid4(),
                user_id=user_id,
                endpoint=endpoint,
                p256dh="a",
                auth="b",
                created_at=timestamp,
                updated_at=timestamp,
            )
        )


def _activity(*, type="visit", id=None, restaurant_id=None, recipients=()):
    return ActivityNotification(
        type=type,
        id=id or uuid4(),
        author_id=uuid4(),
        restaurant_id=restaurant_id or uuid4(),
        recipients=tuple(recipients),
    )


def _configure_vapid(monkeypatch):
    monkeypatch.setattr(push_service.settings, "vapid_private_key", "test-private-key")
    monkeypatch.setattr(push_service.settings, "vapid_public_key", "test-public-key")


def test_activity_notification_is_ignored_when_vapid_is_unconfigured(monkeypatch):
    engine = memory_engine()
    monkeypatch.setattr(push_service, "engine", engine)
    recipient_id = uuid4()
    _insert_subscription(engine, user_id=recipient_id, endpoint="https://push.example/recipient")
    calls = []
    monkeypatch.setattr(
        push_service, "_deliver", lambda subscription, payload: calls.append(subscription)
    )
    monkeypatch.setattr(push_service.settings, "vapid_private_key", None)
    monkeypatch.setattr(push_service.settings, "vapid_public_key", None)

    push_service.send_activity_notification(_activity(recipients=[recipient_id]))

    assert calls == []


def test_activity_notification_reaches_only_the_resolved_recipients(monkeypatch):
    engine = memory_engine()
    monkeypatch.setattr(push_service, "engine", engine)
    _configure_vapid(monkeypatch)
    recipient_id = uuid4()
    _insert_subscription(engine, user_id=recipient_id, endpoint="https://push.example/phone")
    _insert_subscription(engine, user_id=recipient_id, endpoint="https://push.example/laptop")
    _insert_subscription(engine, user_id=uuid4(), endpoint="https://push.example/stranger")
    delivered = []
    monkeypatch.setattr(
        push_service,
        "_deliver",
        lambda subscription, payload: delivered.append((subscription["endpoint"], payload)),
    )
    visit = _activity(type="visit", recipients=[recipient_id])

    push_service.send_activity_notification(visit)

    assert sorted(endpoint for endpoint, _ in delivered) == [
        "https://push.example/laptop",
        "https://push.example/phone",
    ]
    payload = json.loads(delivered[0][1])
    assert payload["url"] == f"/visits/{visit.id}"
    assert payload["type"] == "visit"


def test_activity_notification_survives_one_failing_subscription(monkeypatch):
    engine = memory_engine()
    monkeypatch.setattr(push_service, "engine", engine)
    _configure_vapid(monkeypatch)
    first_id, second_id = uuid4(), uuid4()
    _insert_subscription(engine, user_id=first_id, endpoint="https://push.example/broken")
    _insert_subscription(engine, user_id=second_id, endpoint="https://push.example/working")
    delivered = []

    def fake_deliver(subscription, payload):
        if subscription["endpoint"].endswith("broken"):
            raise RuntimeError("simulated delivery failure")
        delivered.append(subscription["endpoint"])

    monkeypatch.setattr(push_service, "_deliver", fake_deliver)
    push_service.send_activity_notification(_activity(recipients=[first_id, second_id]))

    assert delivered == ["https://push.example/working"]


def test_photo_group_notification_opens_the_first_photo_of_the_act(monkeypatch):
    engine = memory_engine()
    monkeypatch.setattr(push_service, "engine", engine)
    _configure_vapid(monkeypatch)
    recipient_id = uuid4()
    _insert_subscription(engine, user_id=recipient_id, endpoint="https://push.example/phone")
    upload_group, first_photo_id = uuid4(), uuid4()
    with engine.begin() as connection:
        for photo_id, minute in ((first_photo_id, 0), (uuid4(), 1)):
            connection.execute(
                insert(photos).values(
                    id=photo_id,
                    author_id=uuid4(),
                    restaurant_id=uuid4(),
                    storage_key=f"photos/{photo_id}",
                    content_type="image/webp",
                    size_bytes=1,
                    visibility="public",
                    kind="menu",
                    upload_group=upload_group,
                    created_at=datetime(2026, 1, 1, 12, minute, tzinfo=UTC),
                )
            )
    payloads = []
    monkeypatch.setattr(
        push_service, "_deliver", lambda subscription, payload: payloads.append(payload)
    )

    push_service.send_activity_notification(
        _activity(type="photo", id=upload_group, recipients=[recipient_id])
    )

    assert json.loads(payloads[0])["url"] == f"/photos/{first_photo_id}"


def test_deliver_removes_subscription_on_gone_status(monkeypatch):
    engine = memory_engine()
    monkeypatch.setattr(push_service, "engine", engine)
    subscription_id = uuid4()
    _insert_subscription_with_id(
        engine, subscription_id, user_id=uuid4(), endpoint="https://push.example/gone"
    )

    class FakeResponse:
        status_code = 410

    def fake_webpush(**kwargs):
        raise WebPushException("gone", response=FakeResponse())

    monkeypatch.setattr(push_service, "webpush", fake_webpush)
    push_service._deliver(
        {
            "id": subscription_id,
            "endpoint": "https://push.example/gone",
            "p256dh": "a",
            "auth": "b",
        },
        "{}",
    )

    with engine.connect() as connection:
        remaining = connection.scalar(select(push_subscriptions.c.id))
    assert remaining is None


def test_deliver_asks_the_push_service_to_hold_and_wake(monkeypatch):
    captured = {}
    monkeypatch.setattr(push_service, "webpush", lambda **kwargs: captured.update(kwargs))
    push_service._deliver(
        {"id": uuid4(), "endpoint": "https://push.example/x", "p256dh": "a", "auth": "b"},
        "{}",
    )
    # TTL 0 would let the push service drop it while the app is closed.
    assert captured["ttl"] > 0
    assert captured["timeout"] > 0
    assert captured["headers"]["Urgency"] == "high"


def test_deliver_keeps_subscription_on_network_error(monkeypatch):
    engine = memory_engine()
    monkeypatch.setattr(push_service, "engine", engine)
    subscription_id = uuid4()
    _insert_subscription_with_id(
        engine, subscription_id, user_id=uuid4(), endpoint="https://push.example/slow"
    )

    def fake_webpush(**kwargs):
        raise RequestsTimeout("push service timed out")

    monkeypatch.setattr(push_service, "webpush", fake_webpush)
    push_service._deliver(
        {
            "id": subscription_id,
            "endpoint": "https://push.example/slow",
            "p256dh": "a",
            "auth": "b",
        },
        "{}",
    )

    with engine.connect() as connection:
        remaining = connection.scalar(select(push_subscriptions.c.id))
    assert remaining == subscription_id


def _insert_subscription_with_id(engine, subscription_id, *, user_id, endpoint):
    timestamp = datetime.now(UTC)
    with engine.begin() as connection:
        connection.execute(
            insert(push_subscriptions).values(
                id=subscription_id,
                user_id=user_id,
                endpoint=endpoint,
                p256dh="a",
                auth="b",
                created_at=timestamp,
                updated_at=timestamp,
            )
        )


def test_register_and_remove_subscription_raise_push_store_error_on_database_failure(monkeypatch):
    class BrokenEngine:
        def connect(self):
            raise SQLAlchemyError("database unavailable")

        def begin(self):
            raise SQLAlchemyError("database unavailable")

    monkeypatch.setattr(push_service, "engine", BrokenEngine())
    with pytest.raises(push_service.PushStoreError):
        push_service.register_subscription(
            user_id=uuid4(), endpoint="https://push.example/x", p256dh="a", auth="b"
        )
    with pytest.raises(push_service.PushStoreError):
        push_service.remove_subscription(user_id=uuid4(), endpoint="https://push.example/x")
