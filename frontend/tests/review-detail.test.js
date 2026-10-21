import assert from "node:assert/strict";
import test from "node:test";

import { ApiError } from "../src/api.js";
import { REVIEW_DETAIL_STATES, createReviewDetailController } from "../src/review-detail.js";

const review = Object.freeze({
  id: "30000000-0000-4000-8000-000000000001",
  dish_name: "Ceviche",
  text: "Muy fresco",
  visibility: "public",
  author: { id: "u1", handle: "@demo", name: "Demo" },
  restaurant: { id: "r1", name: "Restaurante" },
  photo: { id: "p1", content_type: "image/png", content_url: "/api/v1/photos/p1/content" },
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
});

test("a successful load exposes the review", async () => {
  const controller = createReviewDetailController({
    api: { review: async () => review },
  });

  await controller.load(review.id);

  assert.equal(controller.state.status, REVIEW_DETAIL_STATES.READY);
  assert.deepEqual(controller.state.review, review);
});

test("a 404 is reported as not found, distinct from other errors", async () => {
  const controller = createReviewDetailController({
    api: {
      review: async () => {
        throw new ApiError("Resource not found", { kind: "http", status: 404 });
      },
    },
  });

  await controller.load(review.id);

  assert.equal(controller.state.status, REVIEW_DETAIL_STATES.NOT_FOUND);
});

test("a 401 notifies the caller instead of transitioning locally", async () => {
  let unauthorizedCalls = 0;
  const controller = createReviewDetailController({
    api: {
      review: async () => {
        throw new ApiError("Not authenticated", { kind: "http", status: 401 });
      },
    },
    onUnauthorized: () => {
      unauthorizedCalls += 1;
    },
  });

  await controller.load(review.id);

  assert.equal(unauthorizedCalls, 1);
});

test("a network failure is a recoverable error", async () => {
  const controller = createReviewDetailController({
    api: {
      review: async () => {
        throw new ApiError("fetch failed", { kind: "network" });
      },
    },
  });

  await controller.load(review.id);

  assert.equal(controller.state.status, REVIEW_DETAIL_STATES.ERROR);
});
