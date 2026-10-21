import { ApiError } from "./api.js";

export const REVIEW_FORM_STATES = Object.freeze({
  IDLE: "idle",
  SUBMITTING: "submitting",
  SUCCESS: "success",
  ERROR: "error",
});

export function createReviewFormController({
  api,
  isOnline = () => navigator.onLine,
  onStateChange = () => {},
}) {
  let state;

  function transition(status, details) {
    state = Object.freeze({ status, ...details });
    onStateChange(state);
    return state;
  }

  function reset() {
    return transition(REVIEW_FORM_STATES.IDLE, { message: "", kind: "neutral" });
  }

  async function submit({ restaurantId, dishName, text, photoFile }) {
    if (!isOnline()) {
      return transition(REVIEW_FORM_STATES.ERROR, {
        message: "Necesitas conexión para publicar una reseña.",
        kind: "error",
      });
    }

    transition(REVIEW_FORM_STATES.SUBMITTING, {
      message: "Publicando la reseña…",
      kind: "neutral",
    });

    const formData = new FormData();
    formData.append("restaurant_id", restaurantId);
    formData.append("dish_name", dishName);
    formData.append("text", text);
    formData.append("photo", photoFile);

    try {
      const review = await api.createReview(formData);
      return transition(REVIEW_FORM_STATES.SUCCESS, {
        review,
        message: "Reseña publicada correctamente.",
        kind: "success",
      });
    } catch (error) {
      if (error instanceof ApiError && error.kind === "network") {
        return transition(REVIEW_FORM_STATES.ERROR, {
          message: "Se perdió la conexión mientras se enviaba. La reseña no se publicó.",
          kind: "error",
        });
      }
      const message =
        error instanceof ApiError ? error.message : "No fue posible publicar la reseña.";
      return transition(REVIEW_FORM_STATES.ERROR, { message, kind: "error" });
    }
  }

  reset();

  return Object.freeze({
    get state() {
      return state;
    },
    submit,
    reset,
  });
}
