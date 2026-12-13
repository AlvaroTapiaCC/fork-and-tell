import assert from "node:assert/strict";
import { test } from "vitest";

import { activityKey, activityPath, activityPhotos, toActivityItem, withOfflinePhotoUrls } from "../src/utils/activity.js";

const photoActivity = {
  type: "photo",
  occurred_at: "2026-08-20T12:00:00Z",
  published_at: "2026-08-20T12:00:00Z",
  photo: {
    kind: "menu",
    visibility: "public",
    photos: [
      { id: "p1", content_url: "/api/v1/photos/p1/content" },
      { id: "p2", content_url: "/api/v1/photos/p2/content" },
    ],
  },
};

test("photos are found wherever each class of activity keeps them", () => {
  const review = toActivityItem("review", {
    id: "r1",
    created_at: "2026-08-20T12:00:00Z",
    photo: { id: "p9", content_url: "/api/v1/photos/p9/content" },
  });
  const visit = toActivityItem("visit", { id: "v1", occurred_at: "2026-08-19T12:00:00Z", created_at: "2026-08-21T12:00:00Z" });

  assert.deepEqual(activityPhotos(review).map((photo) => photo.id), ["p9"]);
  assert.deepEqual(activityPhotos(photoActivity).map((photo) => photo.id), ["p1", "p2"]);
  assert.deepEqual(activityPhotos(visit), []);
});

test("the offline copy replaces only the photos that were stored", () => {
  const offlineUrls = new Map([["/api/v1/photos/p1/content", "blob:local-1"]]);

  const offlineItem = withOfflinePhotoUrls(photoActivity, offlineUrls);

  assert.deepEqual(
    offlineItem.photo.photos.map((photo) => photo.content_url),
    ["blob:local-1", "/api/v1/photos/p2/content"],
  );
  // The original item is not mutated.
  assert.equal(photoActivity.photo.photos[0].content_url, "/api/v1/photos/p1/content");
});

test("every activity has a route and a stable key", () => {
  assert.equal(activityPath("photo", photoActivity.photo), "/photos/p1");
  assert.equal(activityPath("visit", { id: "v1" }), "/visits/v1");
  assert.equal(activityPath("evaluation", { id: "e1" }), "/evaluations/e1");
  assert.equal(activityKey(photoActivity), "photo-p1");
});

test("a detail object becomes an envelope dated by its creation", () => {
  const item = toActivityItem("evaluation", { id: "e1", created_at: "2026-08-26T18:00:00Z" });

  assert.equal(item.type, "evaluation");
  assert.equal(item.published_at, "2026-08-26T18:00:00Z");
  assert.equal(item.evaluation.id, "e1");
});
