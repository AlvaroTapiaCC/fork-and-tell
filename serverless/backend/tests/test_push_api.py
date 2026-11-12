"""Endpoints de suscripciones en la función de cuentas."""

from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

import accounts
from app.api.dependencies import get_current_session
from app.core.config import settings
from app.services import push_subscriptions as push_service
from app.services.auth import AuthenticatedSession

ORIGIN = "http://testserver"
SUBSCRIPTION = {
    "endpoint": "https://web.push.apple.com/abc",
    "keys": {"p256dh": "BPub", "auth": "secret"},
}


@pytest.fixture
def client():
    yield TestClient(accounts.app)
    accounts.app.dependency_overrides.clear()


@pytest.fixture
def session():
    user_id = uuid4()
    current = AuthenticatedSession.__new__(AuthenticatedSession)
    object.__setattr__(current, "user_id", user_id)
    accounts.app.dependency_overrides[get_current_session] = lambda: current
    return user_id


@pytest.fixture
def calls(monkeypatch):
    recorded = []
    monkeypatch.setattr(
        push_service, "register_subscription", lambda **kwargs: recorded.append(("add", kwargs))
    )
    monkeypatch.setattr(
        push_service, "remove_subscription", lambda **kwargs: recorded.append(("remove", kwargs))
    )
    return recorded


def test_public_key_is_served_when_configured(client, monkeypatch):
    monkeypatch.setattr(settings, "vapid_public_key", "BPublicKey")
    response = client.get("/api/v1/push/public-key")
    assert response.status_code == 200
    assert response.json() == {"public_key": "BPublicKey"}


def test_public_key_is_unavailable_without_configuration(client, monkeypatch):
    monkeypatch.setattr(settings, "vapid_public_key", None)
    assert client.get("/api/v1/push/public-key").status_code == 503


def test_subscription_is_stored_for_the_session_user(client, session, calls):
    response = client.post(
        "/api/v1/push/subscriptions", json=SUBSCRIPTION, headers={"Origin": ORIGIN}
    )
    assert response.status_code == 204
    assert calls == [
        (
            "add",
            {
                "user_id": session,
                "endpoint": SUBSCRIPTION["endpoint"],
                "p256dh": "BPub",
                "auth": "secret",
            },
        )
    ]


def test_a_client_sent_user_id_is_ignored(client, session, calls):
    body = {**SUBSCRIPTION, "user_id": str(uuid4())}
    client.post("/api/v1/push/subscriptions", json=body, headers={"Origin": ORIGIN})
    assert calls[0][1]["user_id"] == session


def test_subscribing_requires_a_session(client, calls):
    response = client.post(
        "/api/v1/push/subscriptions", json=SUBSCRIPTION, headers={"Origin": ORIGIN}
    )
    assert response.status_code == 401
    assert calls == []


def test_subscribing_from_another_origin_is_rejected(client, session, calls):
    response = client.post(
        "/api/v1/push/subscriptions",
        json=SUBSCRIPTION,
        headers={"Origin": "https://evil.example.com"},
    )
    assert response.status_code == 403
    assert calls == []


def test_non_https_endpoints_are_rejected(client, session, calls):
    body = {**SUBSCRIPTION, "endpoint": "http://169.254.169.254/latest"}
    response = client.post("/api/v1/push/subscriptions", json=body, headers={"Origin": ORIGIN})
    assert response.status_code == 422
    assert calls == []


def test_unsubscribe_only_targets_the_session_user(client, session, calls):
    response = client.request(
        "DELETE",
        "/api/v1/push/subscriptions",
        json={"endpoint": SUBSCRIPTION["endpoint"]},
        headers={"Origin": ORIGIN},
    )
    assert response.status_code == 204
    assert calls == [("remove", {"user_id": session, "endpoint": SUBSCRIPTION["endpoint"]})]


def test_store_failures_become_503(client, session, monkeypatch):
    def fail(**kwargs):
        raise push_service.PushStoreError

    monkeypatch.setattr(push_service, "register_subscription", fail)
    response = client.post(
        "/api/v1/push/subscriptions", json=SUBSCRIPTION, headers={"Origin": ORIGIN}
    )
    assert response.status_code == 503


def test_push_table_is_part_of_the_shared_schema():
    from app.db.schema import metadata

    table = metadata.tables["push_subscriptions"]
    assert {index.name for index in table.indexes} == {
        "uq_push_subscriptions_endpoint",
        "ix_push_subscriptions_user_id",
    }
    assert not table.foreign_keys
