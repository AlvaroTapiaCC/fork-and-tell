"""Emisor de la Lambda dedicada: trato por suscripción, limpieza y resultado."""

import base64
import os
from uuid import uuid4

import pytest

import notifications
from app import push_delivery
from app.core.config import settings
from app.notification_event import NotificationEvent
from app.webpush import PushResult

AUTHOR = str(uuid4())
RESTAURANT = str(uuid4())


def _event(recipients=None, type_="visit"):
    return NotificationEvent.from_payload(
        {
            "type": type_,
            "id": str(uuid4()),
            "author_id": AUTHOR,
            "restaurant_id": RESTAURANT,
            "recipients": recipients if recipients is not None else [str(uuid4())],
        }
    )


def _subscription(endpoint):
    return {"id": uuid4(), "endpoint": endpoint, "p256dh": "k", "auth": "a"}


@pytest.fixture
def vapid(monkeypatch):
    private = base64.urlsafe_b64encode(os.urandom(32)).rstrip(b"=").decode()
    monkeypatch.setattr(settings, "vapid_private_key", private)
    monkeypatch.setattr(settings, "vapid_public_key", "public")
    monkeypatch.setattr(settings, "vapid_subject", "mailto:equipo@example.com")


@pytest.fixture
def store(monkeypatch):
    """Reemplaza DSQL: suscripciones a devolver y las que se borran."""
    state = {"subscriptions": [], "removed": []}
    monkeypatch.setattr(
        push_delivery, "_load", lambda event: (state["subscriptions"], "/visits/1")
    )

    def remove(ids):
        state["removed"].extend(ids)
        return len(ids)

    monkeypatch.setattr(push_delivery, "_remove", remove)
    return state


def _responses(monkeypatch, by_endpoint):
    sent = []

    def send(**kwargs):
        sent.append(kwargs)
        outcome = by_endpoint[kwargs["endpoint"]]
        if isinstance(outcome, Exception):
            raise outcome
        return outcome

    monkeypatch.setattr(push_delivery.webpush, "send", send)
    return sent


def test_one_failing_subscription_does_not_stop_the_others(vapid, store, monkeypatch):
    store["subscriptions"] = [
        _subscription("https://a.push/1"),
        _subscription("https://b.push/2"),
        _subscription("https://c.push/3"),
    ]
    sent = _responses(
        monkeypatch,
        {
            "https://a.push/1": PushResult(status=201),
            "https://b.push/2": PushResult(status=None, error="TimeoutError"),
            "https://c.push/3": PushResult(status=201),
        },
    )

    result = push_delivery.deliver(_event())

    assert len(sent) == 3
    assert result == {"status": "ok", "subscriptions": 3, "sent": 2, "failed": 1, "removed": 0}
    # Un error transitorio conserva la suscripción.
    assert store["removed"] == []


def test_expired_subscriptions_are_removed(vapid, store, monkeypatch):
    gone = _subscription("https://a.push/gone")
    alive = _subscription("https://a.push/alive")
    store["subscriptions"] = [gone, alive]
    _responses(
        monkeypatch,
        {
            "https://a.push/gone": PushResult(status=410, error="HTTPError"),
            "https://a.push/alive": PushResult(status=201),
        },
    )

    result = push_delivery.deliver(_event())

    assert store["removed"] == [gone["id"]]
    assert result["removed"] == 1 and result["sent"] == 1


def test_payload_carries_the_activity_route_and_ttl(vapid, store, monkeypatch):
    store["subscriptions"] = [_subscription("https://a.push/1")]
    sent = _responses(monkeypatch, {"https://a.push/1": PushResult(status=201)})

    push_delivery.deliver(_event(type_="visit"))

    call = sent[0]
    assert b'"url": "/visits/1"' in call["payload"]
    assert call["ttl"] == push_delivery.PUSH_TTL_SECONDS
    assert call["urgency"] == "high"


def test_timeout_leaves_room_before_the_lambda_deadline(vapid, store, monkeypatch):
    store["subscriptions"] = [_subscription("https://a.push/1")]
    sent = _responses(monkeypatch, {"https://a.push/1": PushResult(status=201)})

    push_delivery.deliver(_event(), remaining_seconds=6)

    assert sent[0]["timeout"] == pytest.approx(6 - push_delivery.SAFETY_MARGIN_SECONDS)


def test_without_subscriptions_nothing_is_sent(vapid, store, monkeypatch):
    sent = _responses(monkeypatch, {})
    result = push_delivery.deliver(_event())
    assert sent == [] and result["status"] == "ok" and result["sent"] == 0


def test_without_vapid_keys_nothing_is_sent(store, monkeypatch):
    monkeypatch.setattr(settings, "vapid_private_key", None)
    sent = _responses(monkeypatch, {})
    result = push_delivery.deliver(_event())
    assert sent == [] and result["status"] == "error"


def test_the_result_never_contains_endpoints_or_keys(vapid, store, monkeypatch):
    store["subscriptions"] = [_subscription("https://secret.push/abc")]
    _responses(monkeypatch, {"https://secret.push/abc": PushResult(status=500)})
    result = push_delivery.deliver(_event())
    assert "secret" not in repr(result)


def test_handler_reports_disabled_without_touching_the_database(monkeypatch):
    monkeypatch.setenv("NOTIFICATIONS_ENABLED", "false")
    monkeypatch.setattr(
        push_delivery, "deliver", lambda *a, **k: pytest.fail("must not deliver")
    )
    event = {
        "type": "visit",
        "id": str(uuid4()),
        "author_id": AUTHOR,
        "restaurant_id": RESTAURANT,
        "recipients": [str(uuid4())],
    }
    assert notifications.handler(event, None)["status"] == "disabled"


def test_handler_rejects_an_invalid_event():
    assert notifications.handler({"type": "visit", "recipients": "x"}, None)["status"] == "error"


def test_handler_passes_the_remaining_time_to_the_emitter(monkeypatch):
    monkeypatch.setenv("NOTIFICATIONS_ENABLED", "true")
    received = {}

    def deliver(event, *, remaining_seconds):
        received["remaining"] = remaining_seconds
        return {"status": "ok"}

    monkeypatch.setattr(push_delivery, "deliver", deliver)

    class Context:
        def get_remaining_time_in_millis(self):
            return 14000

    event = {
        "type": "photo",
        "id": str(uuid4()),
        "author_id": AUTHOR,
        "restaurant_id": RESTAURANT,
        "recipients": [str(uuid4()), AUTHOR],
    }
    assert notifications.handler(event, Context()) == {"status": "ok"}
    assert received["remaining"] == 14
