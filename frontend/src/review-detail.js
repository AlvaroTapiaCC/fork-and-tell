import { ApiError } from "./api.js";

export const REVIEW_DETAIL_STATES = Object.freeze({
  IDLE: "idle",
  LOADING: "loading",
  READY: "ready",
  NOT_FOUND: "not-found",
  ERROR: "error",
});

export function createReviewDetailController({
  api,
  onStateChange = () => {},
  onUnauthorized = () => {},
}) {
  let state;

  function transition(status, details) {
    state = Object.freeze({ status, ...details });
    onStateChange(state);
    return state;
  }

  function reset() {
    return transition(REVIEW_DETAIL_STATES.IDLE, { message: "", kind: "neutral" });
  }

  async function load(reviewId) {
    transition(REVIEW_DETAIL_STATES.LOADING, {
      message: "Cargando la reseña…",
      kind: "neutral",
    });
    try {
      const review = await api.review(reviewId);
      return transition(REVIEW_DETAIL_STATES.READY, { review, message: "", kind: "success" });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onUnauthorized(error);
        return state;
      }
      if (error instanceof ApiError && error.status === 404) {
        return transition(REVIEW_DETAIL_STATES.NOT_FOUND, {
          message: "Esta reseña no está disponible.",
          kind: "error",
        });
      }
      return transition(REVIEW_DETAIL_STATES.ERROR, {
        message: "No fue posible cargar la reseña. Vuelve a intentar.",
        kind: "error",
      });
    }
  }

  reset();

  return Object.freeze({
    get state() {
      return state;
    },
    load,
    reset,
  });
}
