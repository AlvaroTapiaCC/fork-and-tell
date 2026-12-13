import assert from "node:assert/strict";
import { test } from "vitest";

import { ApiError, createApiClient, errorDetail } from "../src/services/apiClient.js";

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

test("the API client uses relative URLs and includes browser credentials", async () => {
  const calls = [];
  const responses = [
    jsonResponse({ user_id: "1", handle: "demo" }),
    jsonResponse({ items: [], next_cursor: null }),
    new Response(null, { status: 204 }),
    new Response(null, { status: 204 }),
  ];
  const api = createApiClient(async (path, options) => {
    calls.push({ path, options });
    return responses.shift();
  });

  await api.auth.session();
  await api.restaurants.search();
  await api.auth.login({ email: "demo@example.com", password: "secret" });
  await api.users.follow("demo2");

  assert.deepEqual(
    calls.map(({ path }) => path),
    [
      "/api/v1/auth/session",
      "/api/v1/restaurants?limit=20",
      "/api/v1/auth/login",
      "/api/v1/users/demo2/follow",
    ],
  );
  assert.ok(calls.every(({ options }) => options.credentials === "include"));
  assert.equal(calls[2].options.method, "POST");
  assert.deepEqual(JSON.parse(calls[2].options.body), {
    email: "demo@example.com",
    password: "secret",
  });
  assert.equal(calls[3].options.method, "PUT");
});

test("searches accept a term, a cursor, repeated parameters and cancellation", async () => {
  const received = [];
  const controller = new AbortController();
  const api = createApiClient(async (path, options) => {
    received.push({ path, options });
    return jsonResponse({ items: [], next_cursor: null });
  });

  await api.restaurants.search({ limit: 5, q: "cocina", cursor: "abc" }, { signal: controller.signal });
  await api.restaurants.nearby({
    latitude: -33.4,
    longitude: -70.6,
    radius: 2000,
    cuisineStyles: ["chilena", "peruana"],
  });

  assert.equal(received[0].path, "/api/v1/restaurants?q=cocina&cursor=abc&limit=5");
  assert.equal(received[0].options.signal, controller.signal);
  assert.equal(
    received[1].path,
    "/api/v1/restaurants/nearby?latitude=-33.4&longitude=-70.6&radius=2000&cuisine_style=chilena&cuisine_style=peruana",
  );
});

test("a 401 outside login notifies the unauthorized handler", async () => {
  const api = createApiClient(async () => jsonResponse({ detail: "Not authenticated" }, 401));
  let unauthorizedCalls = 0;
  api.setUnauthorizedHandler(() => {
    unauthorizedCalls += 1;
  });

  await assert.rejects(api.users.feed());
  await assert.rejects(api.auth.login({ email: "x", password: "y" }));

  // Wrong credentials on the login form are not a lost session.
  assert.equal(unauthorizedCalls, 1);
});

test("HTTP errors retain status and use the backend detail", async () => {
  const api = createApiClient(async () =>
    jsonResponse({ detail: "Invalid credentials" }, 401),
  );

  await assert.rejects(api.auth.login({}), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.kind, "http");
    assert.equal(error.status, 401);
    assert.equal(error.message, "Invalid credentials");
    return true;
  });
});

test("validation error arrays become a concise message", () => {
  assert.equal(
    errorDetail(
      {
        detail: [
          { loc: ["body", "email"], msg: "value is not a valid email address" },
          { loc: ["body", "password"], msg: "field required" },
        ],
      },
      "fallback",
    ),
    "value is not a valid email address. field required",
  );
  assert.equal(errorDetail(null, "HTTP 500"), "HTTP 500");
});

test("network failures are distinguishable from HTTP responses", async () => {
  const cause = new TypeError("fetch failed");
  const api = createApiClient(async () => {
    throw cause;
  });

  await assert.rejects(api.auth.session(), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.kind, "network");
    assert.equal(error.status, null);
    assert.equal(error.cause, cause);
    return true;
  });
});
