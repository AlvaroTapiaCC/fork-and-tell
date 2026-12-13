const API_PREFIX = "/api/v1";
const UNAUTHORIZED_STATUS = 401;

export class ApiError extends Error {
  constructor(message, { kind, status = null, payload = null, cause = null }) {
    super(message, cause ? { cause } : undefined);
    this.name = "ApiError";
    this.kind = kind;
    this.status = status;
    this.payload = payload;
  }
}

export function errorDetail(payload, fallback) {
  const detail = payload?.detail ?? payload;
  if (typeof detail === "string" && detail.trim()) {
    return detail;
  }
  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => (typeof item?.msg === "string" ? item.msg : null))
      .filter(Boolean);
    if (messages.length) {
      return messages.join(". ");
    }
  }
  if (typeof detail?.message === "string" && detail.message.trim()) {
    return detail.message;
  }
  return fallback;
}

export function isAbortError(error) {
  return error?.name === "AbortError" || error?.cause?.name === "AbortError";
}

async function responsePayload(response) {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return null;
  }
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function queryString(parameters) {
  const searchParameters = new URLSearchParams();
  for (const [name, value] of Object.entries(parameters)) {
    if (value === undefined || value === null || value === "") {
      continue;
    }
    // Repeatable parameters such as `cuisine_style` travel once per value.
    const values = Array.isArray(value) ? value : [value];
    values.forEach((single) => searchParameters.append(name, String(single)));
  }
  const serialized = searchParameters.toString();
  return serialized ? `?${serialized}` : "";
}

function jsonBody(method, body) {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

export function createApiClient(fetchImplementation = globalThis.fetch) {
  if (typeof fetchImplementation !== "function") {
    throw new TypeError("A Fetch API implementation is required");
  }

  let handleUnauthorized = () => {};

  async function request(path, options = {}) {
    let response;
    try {
      response = await fetchImplementation(path, {
        credentials: "include",
        ...options,
        headers: {
          Accept: "application/json",
          ...options.headers,
        },
      });
    } catch (cause) {
      if (isAbortError(cause)) {
        throw cause;
      }
      throw new ApiError("No fue posible conectar con el servidor.", {
        kind: "network",
        cause,
      });
    }

    const payload = await responsePayload(response);
    if (!response.ok) {
      // Any 401 means the session is gone, wherever it happens; the session
      // context listens to this to return the whole app to the login screen.
      if (response.status === UNAUTHORIZED_STATUS && path !== `${API_PREFIX}/auth/login`) {
        handleUnauthorized();
      }
      throw new ApiError(errorDetail(payload, `HTTP ${response.status}`), {
        kind: "http",
        status: response.status,
        payload,
      });
    }
    return payload;
  }

  const get = (path, parameters = {}, { signal } = {}) =>
    request(`${API_PREFIX}${path}${queryString(parameters)}`, { signal });

  async function fetchPhotoBlob(url, { signal } = {}) {
    let response;
    try {
      response = await fetchImplementation(url, { credentials: "include", signal });
    } catch (cause) {
      throw new ApiError("No fue posible conectar con el servidor.", { kind: "network", cause });
    }
    if (!response.ok) {
      throw new ApiError(`HTTP ${response.status}`, { kind: "http", status: response.status });
    }
    return response.blob();
  }

  return Object.freeze({
    setUnauthorizedHandler(handler) {
      handleUnauthorized = handler;
    },
    fetchPhotoBlob,

    auth: Object.freeze({
      session: (options) => get("/auth/session", {}, options),
      login: (credentials) => request(`${API_PREFIX}/auth/login`, jsonBody("POST", credentials)),
      register: (account) => request(`${API_PREFIX}/auth/register`, jsonBody("POST", account)),
      logout: () => request(`${API_PREFIX}/auth/logout`, { method: "POST" }),
      countries: (options) => get("/countries", {}, options),
    }),

    restaurants: Object.freeze({
      search: ({ q, cursor, limit = 20 } = {}, options) =>
        get("/restaurants", { q, cursor, limit }, options),
      inArea: ({ south, west, north, east }, options) =>
        get("/restaurants/map", { south, west, north, east }, options),
      nearby: ({ latitude, longitude, radius, cuisineStyles = [] }, options) =>
        get(
          "/restaurants/nearby",
          { latitude, longitude, radius, cuisine_style: cuisineStyles },
          options,
        ),
      detail: (restaurantId, options) => get(`/restaurants/${restaurantId}`, {}, options),
      photos: (restaurantId, { cursor, kind } = {}, options) =>
        get(`/restaurants/${restaurantId}/photos`, { cursor, kind }, options),
      evaluations: (restaurantId, { cursor } = {}, options) =>
        get(`/restaurants/${restaurantId}/evaluations`, { cursor }, options),
      create: (restaurant) => request(`${API_PREFIX}/restaurants`, jsonBody("POST", restaurant)),
      follow: (restaurantId) =>
        request(`${API_PREFIX}/restaurants/${restaurantId}/follow`, { method: "PUT" }),
      unfollow: (restaurantId) =>
        request(`${API_PREFIX}/restaurants/${restaurantId}/follow`, { method: "DELETE" }),
      cuisineStyles: (options) => get("/cuisine-styles", {}, options),
    }),

    activity: Object.freeze({
      createVisit: (visit) => request(`${API_PREFIX}/visits`, jsonBody("POST", visit)),
      visit: (visitId, options) => get(`/visits/${visitId}`, {}, options),
      photo: (photoId, options) => get(`/photos/${photoId}`, {}, options),
      createReview: (review) => request(`${API_PREFIX}/reviews`, jsonBody("POST", review)),
      review: (reviewId, options) => get(`/reviews/${reviewId}`, {}, options),
      ratingCriteria: (options) => get("/rating-criteria", {}, options),
      createEvaluation: (evaluation) =>
        request(`${API_PREFIX}/evaluations`, jsonBody("POST", evaluation)),
      evaluation: (evaluationId, options) => get(`/evaluations/${evaluationId}`, {}, options),
    }),

    users: Object.freeze({
      search: ({ q, cursor } = {}, options) => get("/users", { q, cursor }, options),
      profile: (handle, options) => get(`/users/${encodeURIComponent(handle)}`, {}, options),
      activity: (handle, { cursor } = {}, options) =>
        get(`/users/${encodeURIComponent(handle)}/activity`, { cursor }, options),
      follow: (handle) =>
        request(`${API_PREFIX}/users/${encodeURIComponent(handle)}/follow`, { method: "PUT" }),
      unfollow: (handle) =>
        request(`${API_PREFIX}/users/${encodeURIComponent(handle)}/follow`, { method: "DELETE" }),
      feed: ({ cursor, limit = 20 } = {}, options) => get("/feed", { cursor, limit }, options),
    }),

    comments: Object.freeze({
      list: (photoId, { cursor } = {}, options) =>
        get(`/photos/${photoId}/comments`, { cursor }, options),
      replies: (commentId, { cursor } = {}, options) =>
        get(`/comments/${commentId}/replies`, { cursor }, options),
      create: (photoId, comment) =>
        request(`${API_PREFIX}/photos/${photoId}/comments`, jsonBody("POST", comment)),
    }),

    push: Object.freeze({
      publicKey: () => get("/push/public-key"),
      register: (subscription) =>
        request(`${API_PREFIX}/push/subscriptions`, jsonBody("POST", subscription)),
      remove: (endpoint) =>
        request(`${API_PREFIX}/push/subscriptions`, jsonBody("DELETE", { endpoint })),
    }),
  });
}

export const api = createApiClient((...args) => globalThis.fetch(...args));
