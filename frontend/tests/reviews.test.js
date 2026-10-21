import assert from "node:assert/strict";
import test from "node:test";

import { ApiError } from "../src/api.js";
import { REVIEW_FORM_STATES, createReviewFormController } from "../src/reviews.js";

function fakePhoto() {
  return new Blob(["fake-bytes"], { type: "image/png" });
}

test("submitting while offline never reaches the network", async () => {
  let createCalls = 0;
  const controller = createReviewFormController({
    api: {
      createReview: async () => {
        createCalls += 1;
        return {};
      },
    },
    isOnline: () => false,
  });

  await controller.submit({
    restaurantId: "r1",
    dishName: "Ceviche",
    text: "Muy fresco",
    photoFile: fakePhoto(),
  });

  assert.equal(controller.state.status, REVIEW_FORM_STATES.ERROR);
  assert.match(controller.state.message, /conexión/);
  assert.equal(createCalls, 0);
});

test("a successful submission sends multipart fields and returns the created review", async () => {
  let received;
  const createdReview = { id: "review-1" };
  const controller = createReviewFormController({
    api: {
      createReview: async (formData) => {
        received = formData;
        return createdReview;
      },
    },
    isOnline: () => true,
  });

  await controller.submit({
    restaurantId: "r1",
    dishName: "Ceviche",
    text: "Muy fresco",
    photoFile: fakePhoto(),
  });

  assert.equal(controller.state.status, REVIEW_FORM_STATES.SUCCESS);
  assert.equal(controller.state.review, createdReview);
  assert.ok(received instanceof FormData);
  assert.equal(received.get("restaurant_id"), "r1");
  assert.equal(received.get("dish_name"), "Ceviche");
  assert.equal(received.get("text"), "Muy fresco");
  assert.ok(received.get("photo") instanceof Blob);
});

test("losing connection mid-submit reports that the review was not published", async () => {
  const controller = createReviewFormController({
    api: {
      createReview: async () => {
        throw new ApiError("fetch failed", { kind: "network" });
      },
    },
    isOnline: () => true,
  });

  await controller.submit({
    restaurantId: "r1",
    dishName: "Ceviche",
    text: "Muy fresco",
    photoFile: fakePhoto(),
  });

  assert.equal(controller.state.status, REVIEW_FORM_STATES.ERROR);
  assert.match(controller.state.message, /no se publicó/);
});

test("a validation error from the backend surfaces its own message", async () => {
  const controller = createReviewFormController({
    api: {
      createReview: async () => {
        throw new ApiError("Dish name and text cannot be blank", {
          kind: "http",
          status: 422,
        });
      },
    },
    isOnline: () => true,
  });

  await controller.submit({
    restaurantId: "r1",
    dishName: "",
    text: "",
    photoFile: fakePhoto(),
  });

  assert.equal(controller.state.status, REVIEW_FORM_STATES.ERROR);
  assert.equal(controller.state.message, "Dish name and text cannot be blank");
});
