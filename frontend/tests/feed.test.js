import assert from "node:assert/strict";
import test from "node:test";

import { ApiError } from "../src/api.js";
import { FEED_STATES, createFeedController } from "../src/feed.js";

const activity = Object.freeze({
  type: "review",
  occurred_at: "2026-01-01T00:00:00Z",
  review: {
    id: "30000000-0000-4000-8000-000000000001",
    dish_name: "Ceviche",
    text: "Muy fresco",
    visibility: "public",
    author: { id: "u1", handle: "@demo", name: "Demo" },
    restaurant: { id: "r1", name: "Restaurante" },
    photo: { id: "p1", content_type: "image/png", content_url: "/api/v1/photos/p1/content" },
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
});

function fakeOfflineFeed({ snapshot = null, saveCalls = [] } = {}) {
  return {
    getSnapshot: async () => snapshot,
    save: async (payload) => {
      saveCalls.push(payload);
    },
  };
}

test("a successful load persists the feed offline and exposes ready items", async () => {
  const saveCalls = [];
  const controller = createFeedController({
    api: { feed: async () => ({ items: [activity], next_cursor: null }) },
    offlineFeed: fakeOfflineFeed({ saveCalls }),
  });

  await controller.load({ userId: "u1", userHandle: "@demo" });

  assert.equal(controller.state.status, FEED_STATES.READY);
  assert.deepEqual(controller.state.items, [activity]);
  assert.equal(saveCalls.length, 1);
  assert.equal(saveCalls[0].userId, "u1");
});

test("an empty feed is distinct from an error and is still persisted", async () => {
  const saveCalls = [];
  const controller = createFeedController({
    api: { feed: async () => ({ items: [], next_cursor: null }) },
    offlineFeed: fakeOfflineFeed({ saveCalls }),
  });

  await controller.load({ userId: "u1", userHandle: "@demo" });

  assert.equal(controller.state.status, FEED_STATES.EMPTY);
  assert.equal(saveCalls.length, 1);
});

test("a network failure falls back to the offline copy when one exists", async () => {
  const snapshot = {
    userId: "u1",
    userHandle: "@demo",
    updatedAt: "2026-01-01T00:00:00Z",
    items: [activity],
  };
  const controller = createFeedController({
    api: {
      feed: async () => {
        throw new ApiError("fetch failed", { kind: "network" });
      },
    },
    offlineFeed: fakeOfflineFeed({ snapshot }),
  });

  await controller.load({ userId: "u1", userHandle: "@demo" });

  assert.equal(controller.state.status, FEED_STATES.OFFLINE);
  assert.deepEqual(controller.state.items, [activity]);
  assert.match(controller.state.message, /desactualizada/);
});

test("a network failure without any offline copy reports an error", async () => {
  const controller = createFeedController({
    api: {
      feed: async () => {
        throw new ApiError("fetch failed", { kind: "network" });
      },
    },
    offlineFeed: fakeOfflineFeed(),
  });

  await controller.load({ userId: "u1", userHandle: "@demo" });

  assert.equal(controller.state.status, FEED_STATES.ERROR);
});

test("a 401 notifies the caller instead of transitioning to an error", async () => {
  let unauthorizedCalls = 0;
  const controller = createFeedController({
    api: {
      feed: async () => {
        throw new ApiError("Not authenticated", { kind: "http", status: 401 });
      },
    },
    offlineFeed: fakeOfflineFeed(),
    onUnauthorized: () => {
      unauthorizedCalls += 1;
    },
  });

  await controller.load({ userId: "u1", userHandle: "@demo" });

  assert.equal(unauthorizedCalls, 1);
});

test("loadOfflineOnly reads the persisted copy without calling the network", async () => {
  let feedCalls = 0;
  const snapshot = {
    userId: "u1",
    userHandle: "@demo",
    updatedAt: "2026-01-01T00:00:00Z",
    items: [activity],
  };
  const controller = createFeedController({
    api: {
      feed: async () => {
        feedCalls += 1;
        return { items: [], next_cursor: null };
      },
    },
    offlineFeed: fakeOfflineFeed({ snapshot }),
  });

  await controller.loadOfflineOnly();

  assert.equal(controller.state.status, FEED_STATES.OFFLINE);
  assert.equal(feedCalls, 0);
});
