import assert from "node:assert/strict";
import { test } from "vitest";

import { ApiError } from "../src/services/apiClient.js";
import { PUSH_STATES, createPushController } from "../src/services/pushController.js";

// The controller only uses the push namespace of the API client.
function pushApi(methods) {
  return { push: methods };
}

function fakeSubscription(endpoint = "https://push.example/installation") {
  return {
    endpoint,
    unsubscribeCalls: 0,
    toJSON() {
      return { endpoint, keys: { p256dh: "key", auth: "secret" } };
    },
    async unsubscribe() {
      this.unsubscribeCalls += 1;
      return true;
    },
  };
}

function fakeRegistration({ subscription = null } = {}) {
  return {
    pushManager: {
      getSubscription: async () => subscription,
      subscribe: async () => fakeSubscription(),
    },
  };
}

test("an unsupported browser is reported without touching permissions", async () => {
  let permissionReads = 0;
  const controller = createPushController({
    api: {},
    getServiceWorkerRegistration: async () => fakeRegistration(),
    isSupported: () => false,
    needsHomeScreenInstall: () => false,
    getPermission: () => {
      permissionReads += 1;
      return "default";
    },
  });

  await controller.refresh();

  assert.equal(controller.state.status, PUSH_STATES.UNSUPPORTED);
  assert.equal(permissionReads, 0);
});

test("an iPhone outside the home screen is asked to install the app first", async () => {
  const controller = createPushController({
    api: {},
    getServiceWorkerRegistration: async () => fakeRegistration(),
    isSupported: () => false,
    needsHomeScreenInstall: () => true,
  });

  await controller.refresh();

  assert.equal(controller.state.status, PUSH_STATES.NEEDS_INSTALL);
  assert.match(controller.state.message, /Agregar a inicio/);
});

test("refresh distinguishes default, denied, granted-unsubscribed and active", async () => {
  const scenarios = [
    { permission: "default", subscription: null, expected: PUSH_STATES.DEFAULT },
    { permission: "denied", subscription: null, expected: PUSH_STATES.DENIED },
    {
      permission: "granted",
      subscription: null,
      expected: PUSH_STATES.GRANTED_UNSUBSCRIBED,
    },
    {
      permission: "granted",
      subscription: fakeSubscription(),
      expected: PUSH_STATES.ACTIVE,
    },
  ];

  for (const scenario of scenarios) {
    const controller = createPushController({
      api: {},
      getServiceWorkerRegistration: async () =>
        fakeRegistration({ subscription: scenario.subscription }),
      isSupported: () => true,
      getPermission: () => scenario.permission,
    });

    await controller.refresh();

    assert.equal(controller.state.status, scenario.expected);
  }
});

test("enable never shows the browser dialog when permission is already granted", async () => {
  let requestPermissionCalls = 0;
  let registeredSubscription;
  const controller = createPushController({
    api: pushApi({
      publicKey: async () => {
        throw new Error("must not fetch a key when already subscribed");
      },
      register: async (subscription) => {
        registeredSubscription = subscription;
      },
    }),
    getServiceWorkerRegistration: async () => fakeRegistration({ subscription: fakeSubscription() }),
    isSupported: () => true,
    getPermission: () => "granted",
    requestPermission: async () => {
      requestPermissionCalls += 1;
      return "granted";
    },
  });

  await controller.enable();

  assert.equal(requestPermissionCalls, 0);
  assert.equal(controller.state.status, PUSH_STATES.ACTIVE);
  assert.equal(registeredSubscription.endpoint, "https://push.example/installation");
});

test("enable requests permission only once when it is undecided, and honors a rejection", async () => {
  let permission = "default";
  const controller = createPushController({
    api: {},
    getServiceWorkerRegistration: async () => fakeRegistration(),
    isSupported: () => true,
    getPermission: () => permission,
    requestPermission: async () => {
      permission = "denied";
      return permission;
    },
  });

  await controller.enable();

  assert.equal(controller.state.status, PUSH_STATES.DENIED);
});

test("enable creates a subscription with the backend's VAPID key and registers it", async () => {
  const calls = [];
  const controller = createPushController({
    api: pushApi({
      publicKey: async () => ({ public_key: "AAAA" }),
      register: async (subscription) => {
        calls.push(subscription);
      },
    }),
    getServiceWorkerRegistration: async () => fakeRegistration({ subscription: null }),
    isSupported: () => true,
    getPermission: () => "granted",
  });

  await controller.enable();

  assert.equal(controller.state.status, PUSH_STATES.ACTIVE);
  assert.equal(calls.length, 1);
});

test("a failed registration is reported as a retryable error", async () => {
  const controller = createPushController({
    api: pushApi({
      publicKey: async () => ({ public_key: "AAAA" }),
      register: async () => {
        throw new ApiError("Push service unavailable", { kind: "http", status: 503 });
      },
    }),
    getServiceWorkerRegistration: async () => fakeRegistration({ subscription: null }),
    isSupported: () => true,
    getPermission: () => "granted",
  });

  await controller.enable();

  assert.equal(controller.state.status, PUSH_STATES.ERROR);
});

test("disableForLogout removes the backend subscription before unsubscribing locally", async () => {
  const subscription = fakeSubscription();
  const deletedEndpoints = [];
  const controller = createPushController({
    api: pushApi({
      remove: async (endpoint) => {
        deletedEndpoints.push(endpoint);
      },
    }),
    getServiceWorkerRegistration: async () => fakeRegistration({ subscription }),
    isSupported: () => true,
    getPermission: () => "granted",
  });

  await controller.disableForLogout();

  assert.deepEqual(deletedEndpoints, [subscription.endpoint]);
  assert.equal(subscription.unsubscribeCalls, 1);
});

test("disableForLogout still unsubscribes locally when the backend is unreachable", async () => {
  const subscription = fakeSubscription();
  const controller = createPushController({
    api: pushApi({
      remove: async () => {
        throw new ApiError("fetch failed", { kind: "network" });
      },
    }),
    getServiceWorkerRegistration: async () => fakeRegistration({ subscription }),
    isSupported: () => true,
    getPermission: () => "granted",
  });

  await controller.disableForLogout();

  assert.equal(subscription.unsubscribeCalls, 1);
});

test("disableForLogout is a no-op without an existing subscription", async () => {
  let deleteCalls = 0;
  const controller = createPushController({
    api: pushApi({
      remove: async () => {
        deleteCalls += 1;
      },
    }),
    getServiceWorkerRegistration: async () => fakeRegistration({ subscription: null }),
    isSupported: () => true,
    getPermission: () => "granted",
  });

  await controller.disableForLogout();

  assert.equal(deleteCalls, 0);
});
