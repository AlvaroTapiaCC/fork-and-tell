import "./style.css";

import { createApiClient } from "./api.js";
import { AUTH_STATES, createAuthController } from "./auth.js";
import {
  RESTAURANT_STATES,
  createRestaurantsController,
} from "./restaurants.js";
import { FEED_STATES, createFeedController } from "./feed.js";
import { REVIEW_FORM_STATES, createReviewFormController } from "./reviews.js";
import { REVIEW_DETAIL_STATES, createReviewDetailController } from "./review-detail.js";
import { createOfflineFeedStore } from "./offline-db.js";
import { PUSH_STATES, createPushController } from "./push.js";

const apiStatus = document.querySelector("#api-status");
const checkApiButton = document.querySelector("#check-api");
const connectivityStatus = document.querySelector("#connectivity-status");
const authCard = document.querySelector("#auth-card");
const authStatus = document.querySelector("#auth-status");
const authPanels = {
  [AUTH_STATES.LOADING]: document.querySelector("#auth-loading"),
  [AUTH_STATES.ANONYMOUS]: document.querySelector("#auth-anonymous"),
  [AUTH_STATES.AUTHENTICATED]: document.querySelector("#auth-authenticated"),
  [AUTH_STATES.UNAVAILABLE]: document.querySelector("#auth-unavailable"),
};
const loginForm = document.querySelector("#login-form");
const loginButton = loginForm.querySelector('button[type="submit"]');
const passwordInput = document.querySelector("#password");
const logoutButton = document.querySelector("#logout");
const retrySessionButton = document.querySelector("#retry-session");
const sessionName = document.querySelector("#session-name");
const sessionHandle = document.querySelector("#session-handle");
const sessionEmail = document.querySelector("#session-email");
const sessionExpiration = document.querySelector("#session-expiration");
const restaurantsCard = document.querySelector("#restaurants-card");
const restaurantsStatus = document.querySelector("#restaurants-status");
const restaurantsList = document.querySelector("#restaurants-list");
const retryRestaurantsButton = document.querySelector("#retry-restaurants");
const restaurantPanels = {
  [RESTAURANT_STATES.LOADING]: document.querySelector("#restaurants-loading"),
  [RESTAURANT_STATES.READY]: document.querySelector("#restaurants-ready"),
  [RESTAURANT_STATES.EMPTY]: document.querySelector("#restaurants-empty"),
  [RESTAURANT_STATES.ERROR]: document.querySelector("#restaurants-error"),
};
const currentOrigin = document.querySelector("#current-origin");

const pushCard = document.querySelector("#push-card");
const enablePushButton = document.querySelector("#enable-push");
const pushStatus = document.querySelector("#push-status");

const feedView = document.querySelector("#feed-view");
const feedCard = document.querySelector("#feed-card");
const feedList = document.querySelector("#feed-list");
const feedStatus = document.querySelector("#feed-status");

const reviewFormCard = document.querySelector("#review-form-card");
const reviewFormElement = document.querySelector("#review-form");
const reviewRestaurantSelect = document.querySelector("#review-restaurant");
const reviewDishNameInput = document.querySelector("#review-dish-name");
const reviewTextInput = document.querySelector("#review-text");
const reviewPhotoInput = document.querySelector("#review-photo");
const reviewSubmitButton = document.querySelector("#review-submit");
const reviewFormStatus = document.querySelector("#review-form-status");

const reviewDetailView = document.querySelector("#review-detail-view");
const reviewDetailContent = document.querySelector("#review-detail-content");
const reviewDetailStatus = document.querySelector("#review-detail-status");
const backToFeedButton = document.querySelector("#back-to-feed");

const api = createApiClient();
const offlineFeed = createOfflineFeedStore();

currentOrigin.textContent = window.location.origin;

let currentUser = null;
let pendingReviewId = parseReviewIdFromPath(window.location.pathname);

function parseReviewIdFromPath(pathname) {
  const match = pathname.match(/^\/reviews\/([^/]+)$/);
  return match ? match[1] : null;
}

function showStatus(element, message, kind = "neutral") {
  element.textContent = message;
  element.dataset.kind = kind;
}

function formatExpiration(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Fecha de caducación no disponible";
  }
  return `${new Intl.DateTimeFormat(undefined, {
    dateStyle: "long",
    timeStyle: "short",
  }).format(date)} (hora local)`;
}

function createRestaurantItem(restaurant) {
  const item = document.createElement("li");
  item.className = "restaurant-item";

  const article = document.createElement("article");
  const name = document.createElement("h3");
  name.textContent = restaurant.name;
  const address = document.createElement("address");
  address.textContent = restaurant.address;
  const styles = document.createElement("ul");
  styles.className = "cuisine-list";
  styles.setAttribute("aria-label", "Estilos de comida");

  for (const cuisine of restaurant.cuisine_styles) {
    const style = document.createElement("li");
    style.textContent = cuisine.name;
    styles.append(style);
  }

  article.append(name, address, styles);
  item.append(article);
  return item;
}

function populateRestaurantOptions(restaurantList) {
  reviewRestaurantSelect.replaceChildren();
  for (const restaurant of restaurantList) {
    const option = document.createElement("option");
    option.value = restaurant.id;
    option.textContent = restaurant.name;
    reviewRestaurantSelect.append(option);
  }
}

function renderRestaurants(state) {
  restaurantsCard.dataset.state = state.status;
  restaurantsCard.setAttribute(
    "aria-busy",
    String(state.status === RESTAURANT_STATES.LOADING),
  );
  for (const [name, panel] of Object.entries(restaurantPanels)) {
    panel.hidden = name !== state.status;
  }

  showStatus(restaurantsStatus, state.message, state.kind);
  retryRestaurantsButton.disabled = state.status === RESTAURANT_STATES.LOADING;
  restaurantsList.replaceChildren();

  if (state.status === RESTAURANT_STATES.READY) {
    restaurantsList.append(...state.items.map(createRestaurantItem));
    populateRestaurantOptions(state.items);
  }
}

// Shared between the feed list and the single-review view so the two
// screens never drift out of sync on how a review is presented.
function createReviewCard(review, { photoUrl = review.photo.content_url, linkToDetail = false } = {}) {
  const card = document.createElement(linkToDetail ? "li" : "article");
  card.className = linkToDetail ? "review-card feed-item" : "review-card";

  const heading = document.createElement("h3");
  heading.textContent = `${review.dish_name} · ${review.restaurant.name}`;

  const meta = document.createElement("p");
  meta.className = "review-meta";
  meta.textContent = `${review.author.name} · ${new Date(review.created_at).toLocaleString()}`;

  let photoElement;
  if (photoUrl) {
    photoElement = document.createElement("img");
    photoElement.src = photoUrl;
    photoElement.alt = `Fotografía de ${review.dish_name}`;
  } else {
    photoElement = document.createElement("div");
    photoElement.className = "photo-placeholder";
    photoElement.textContent = "Fotografía no disponible sin conexión";
  }

  const text = document.createElement("p");
  text.textContent = review.text;

  card.append(heading, meta, photoElement, text);

  if (linkToDetail) {
    const detailLink = document.createElement("a");
    detailLink.href = `/reviews/${review.id}`;
    detailLink.textContent = "Ver detalle";
    detailLink.addEventListener("click", (event) => {
      event.preventDefault();
      navigateToReview(review.id);
    });
    card.append(detailLink);
  }

  return card;
}

function renderFeed(state) {
  feedCard.dataset.state = state.status;
  showStatus(feedStatus, state.message, state.kind);
  feedList.replaceChildren();
  if (state.status === FEED_STATES.READY || state.status === FEED_STATES.OFFLINE) {
    feedList.append(
      ...state.items.map((item) =>
        createReviewCard(item.review, {
          photoUrl: item.offlinePhotoUrl ?? item.review.photo.content_url,
          linkToDetail: true,
        }),
      ),
    );
  }
}

function renderReviewForm(state) {
  showStatus(reviewFormStatus, state.message, state.kind);
  reviewSubmitButton.disabled = state.status === REVIEW_FORM_STATES.SUBMITTING || !navigator.onLine;
  if (state.status === REVIEW_FORM_STATES.SUCCESS) {
    reviewFormElement.reset();
    if (currentUser) {
      feed.load({ userId: currentUser.id, userHandle: currentUser.handle });
    }
  }
}

function renderReviewDetail(state) {
  showStatus(reviewDetailStatus, state.message, state.kind);
  reviewDetailContent.replaceChildren();
  if (state.status === REVIEW_DETAIL_STATES.READY) {
    reviewDetailContent.append(createReviewCard(state.review));
  }
}

function renderPush(state) {
  const kind =
    state.status === PUSH_STATES.ACTIVE
      ? "success"
      : state.status === PUSH_STATES.ERROR || state.status === PUSH_STATES.DENIED
        ? "error"
        : "neutral";
  showStatus(pushStatus, state.message, kind);
  enablePushButton.hidden = state.status === PUSH_STATES.UNSUPPORTED;
  enablePushButton.disabled = state.busy;
}

function updateConnectivity() {
  const isOnline = navigator.onLine;
  showStatus(
    connectivityStatus,
    isOnline ? "En línea" : "Sin conexión: el contenido puede estar desactualizado.",
    isOnline ? "success" : "error",
  );
  const disableWrites = !isOnline;
  reviewSubmitButton.disabled = disableWrites || reviewForm.state.status === REVIEW_FORM_STATES.SUBMITTING;
  reviewRestaurantSelect.disabled = disableWrites;
  reviewDishNameInput.disabled = disableWrites;
  reviewTextInput.disabled = disableWrites;
  reviewPhotoInput.disabled = disableWrites;
}

// The review detail works as its own screen: style.css hides the other cards
// while data-view is "review", without touching their own hidden state.
function showFeedView() {
  document.body.dataset.view = "feed";
  feedView.hidden = false;
  reviewDetailView.hidden = true;
  renderFeed(feed.state);
}

function showReviewDetailView(reviewId) {
  document.body.dataset.view = "review";
  feedView.hidden = true;
  reviewDetailView.hidden = false;
  window.scrollTo(0, 0);
  reviewDetail.load(reviewId);
}

function navigateToReview(reviewId) {
  history.pushState({}, "", `/reviews/${reviewId}`);
  showReviewDetailView(reviewId);
}

function navigateToFeed() {
  history.pushState({}, "", "/");
  showFeedView();
}

async function showAuthenticatedFeed(user) {
  currentUser = user;
  feedCard.hidden = false;
  reviewFormCard.hidden = false;
  if (pendingReviewId) {
    const reviewId = pendingReviewId;
    pendingReviewId = null;
    navigateToReview(reviewId);
    return;
  }
  showFeedView();
  await feed.load({ userId: user.id, userHandle: user.handle });
}

async function showOfflineFeedIfAvailable() {
  const snapshot = await offlineFeed.getSnapshot();
  if (!snapshot) {
    feed.reset();
    showFeedView();
    return;
  }
  feedCard.hidden = false;
  showFeedView();
  await feed.loadOfflineOnly();
}

function renderAuth(state) {
  authCard.dataset.state = state.status;
  authCard.setAttribute("aria-busy", String(state.status === AUTH_STATES.LOADING));
  for (const [name, panel] of Object.entries(authPanels)) {
    panel.hidden = name !== state.status;
  }

  showStatus(authStatus, state.message, state.kind);
  loginButton.disabled = state.status === AUTH_STATES.LOADING;
  logoutButton.disabled = state.status === AUTH_STATES.LOADING;
  retrySessionButton.disabled = state.status === AUTH_STATES.LOADING;

  if (state.status === AUTH_STATES.AUTHENTICATED) {
    sessionName.textContent = state.session.user.name;
    sessionHandle.textContent = state.session.user.handle;
    sessionEmail.textContent = state.session.user.email;
    sessionExpiration.dateTime = state.session.expires_at;
    sessionExpiration.textContent = formatExpiration(state.session.expires_at);
    restaurantsCard.hidden = false;
    restaurants.load();
    pushCard.hidden = false;
    pushController.refresh();
    showAuthenticatedFeed(state.session.user);
    return;
  }

  restaurantsCard.hidden = true;
  restaurants.reset();
  pushCard.hidden = true;
  reviewFormCard.hidden = true;
  feedCard.hidden = true;
  currentUser = null;

  if (state.status === AUTH_STATES.ANONYMOUS) {
    // A confirmed absence of a session (login rejected, or the backend
    // reports the session as gone) must never leave protected content
    // reachable offline for whoever opens the app next.
    offlineFeed.clear();
    // Without a session the backend row can't be deleted, but this
    // installation must stop receiving the previous account's notifications.
    pushController.discardInstallationSubscription();
    feed.reset();
    showFeedView();
  } else if (state.status === AUTH_STATES.UNAVAILABLE) {
    showOfflineFeedIfAvailable();
  }
}

let auth;
const restaurants = createRestaurantsController({
  api,
  onStateChange: renderRestaurants,
  onUnauthorized: () => auth.invalidateSession(),
});
const feed = createFeedController({
  api,
  offlineFeed,
  onStateChange: renderFeed,
  onUnauthorized: () => auth.invalidateSession(),
});
const reviewForm = createReviewFormController({ api, onStateChange: renderReviewForm });
const reviewDetail = createReviewDetailController({
  api,
  onStateChange: renderReviewDetail,
  onUnauthorized: () => auth.invalidateSession(),
});
const pushController = createPushController({
  api,
  getServiceWorkerRegistration: () =>
    "serviceWorker" in navigator ? navigator.serviceWorker.ready : Promise.resolve(null),
  getExistingServiceWorkerRegistration: async () =>
    "serviceWorker" in navigator ? ((await navigator.serviceWorker.getRegistration()) ?? null) : null,
  onStateChange: renderPush,
});
auth = createAuthController({ api, onStateChange: renderAuth });

async function checkApi() {
  checkApiButton.disabled = true;
  showStatus(apiStatus, "Consultando /healthz…");

  try {
    const payload = await api.health();
    showStatus(apiStatus, `API disponible: ${payload.status}`, "success");
  } catch (error) {
    showStatus(apiStatus, `No fue posible conectar: ${error.message}`, "error");
  } finally {
    checkApiButton.disabled = false;
  }
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(loginForm);
  await auth.login(Object.fromEntries(formData.entries()));
  if (auth.state.status === AUTH_STATES.AUTHENTICATED) {
    passwordInput.value = "";
  } else if (auth.state.status === AUTH_STATES.ANONYMOUS) {
    passwordInput.focus();
  }
});

logoutButton.addEventListener("click", async () => {
  // Logout is a write: without a connection nothing may change, not even the
  // local push subscription, or the session would outlive its notifications.
  if (!navigator.onLine) {
    showStatus(authStatus, "Cerrar sesión requiere conexión.", "error");
    return;
  }
  // The subscription must be removed from the backend while the session
  // cookie is still valid, so this has to run before auth.logout().
  await pushController.disableForLogout();
  await auth.logout();
});
retrySessionButton.addEventListener("click", () => auth.restoreSession());
retryRestaurantsButton.addEventListener("click", () => restaurants.load());
checkApiButton.addEventListener("click", checkApi);
enablePushButton.addEventListener("click", () => pushController.enable());
backToFeedButton.addEventListener("click", () => navigateToFeed());

reviewFormElement.addEventListener("submit", async (event) => {
  event.preventDefault();
  await reviewForm.submit({
    restaurantId: reviewRestaurantSelect.value,
    dishName: reviewDishNameInput.value.trim(),
    text: reviewTextInput.value.trim(),
    photoFile: reviewPhotoInput.files[0],
  });
});

window.addEventListener("popstate", () => {
  if (auth.state.status !== AUTH_STATES.AUTHENTICATED) {
    return;
  }
  const reviewId = parseReviewIdFromPath(window.location.pathname);
  if (reviewId) {
    showReviewDetailView(reviewId);
  } else {
    showFeedView();
  }
});

// Losing the connection with the app already open shows the same read-only
// view as opening it offline: the saved feed copy, flagged as possibly
// outdated, and no write operations or content that can't be refreshed.
function showOfflineReadOnly() {
  if (auth.state.status !== AUTH_STATES.AUTHENTICATED) {
    return;
  }
  restaurantsCard.hidden = true;
  pushCard.hidden = true;
  reviewFormCard.hidden = true;
  feed.loadOfflineOnly();
}

// Coming back online does not prove the session is still valid: it may have
// expired or been revoked while offline. Protected operations stay disabled
// (the authenticated cards are hidden while auth is loading) until the
// backend confirms the session again.
function reverifyAfterReconnect() {
  if (auth.state.status === AUTH_STATES.LOADING) {
    return;
  }
  pendingReviewId = parseReviewIdFromPath(window.location.pathname);
  auth.restoreSession();
}

let lastKnownOnline = navigator.onLine;

// iOS may resume a suspended home-screen app without delivering the
// online/offline events that happened meanwhile, so the connection is also
// re-checked whenever the app becomes visible again.
function syncConnectivity() {
  updateConnectivity();
  const isOnline = navigator.onLine;
  if (isOnline === lastKnownOnline) {
    return;
  }
  lastKnownOnline = isOnline;
  // Keeps the "Estado de la API" card from showing a result from before the
  // connection changed.
  checkApi();
  if (isOnline) {
    reverifyAfterReconnect();
  } else {
    showOfflineReadOnly();
  }
}

window.addEventListener("online", syncConnectivity);
window.addEventListener("offline", syncConnectivity);
window.addEventListener("pageshow", syncConnectivity);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    syncConnectivity();
  }
});

// The service worker asks an already open window to show a review when its
// notification is selected, instead of reloading it with navigate().
function openReviewFromNotification(url) {
  const reviewId = parseReviewIdFromPath(new URL(url, window.location.origin).pathname);
  if (!reviewId) {
    return;
  }
  if (auth.state.status === AUTH_STATES.AUTHENTICATED) {
    navigateToReview(reviewId);
    return;
  }
  // Shown once the session is confirmed (see showAuthenticatedFeed).
  pendingReviewId = reviewId;
  history.replaceState({}, "", `/reviews/${reviewId}`);
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) {
    return;
  }
  navigator.serviceWorker.addEventListener("message", (event) => {
    if (event.data?.type === "OPEN_REVIEW" && typeof event.data.url === "string") {
      openReviewFromNotification(event.data.url);
    }
  });

  // On the very first visit clients.claim() also fires controllerchange;
  // that is not an update, so only a page that already had a controller
  // reloads.
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.register("/sw.js").then((registration) => {
    registration.addEventListener("updatefound", () => {
      const installingWorker = registration.installing;
      if (!installingWorker) {
        return;
      }
      installingWorker.addEventListener("statechange", () => {
        // A new worker finishing install while an old one still controls
        // the page means an update is ready; hand it control right away
        // and reload below so this tab never mixes old and new assets.
        if (installingWorker.state === "installed" && navigator.serviceWorker.controller) {
          installingWorker.postMessage("SKIP_WAITING");
        }
      });
    });
  });

  let hasReloadedForUpdate = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || hasReloadedForUpdate) {
      return;
    }
    hasReloadedForUpdate = true;
    window.location.reload();
  });
}

updateConnectivity();
registerServiceWorker();
checkApi();
auth.restoreSession();
