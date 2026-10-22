import { activityPhotos, withOfflinePhotoUrls } from "../utils/activity.js";

const DATABASE_NAME = "fork-and-tell-offline";
const DATABASE_VERSION = 2;
const SNAPSHOT_STORE = "feedSnapshot";
const PHOTO_STORE = "feedPhotos";
const SNAPSHOT_KEY = "current";

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    // Version 2 keys photos by their URL so every class of activity can be
    // stored. Older stores are dropped rather than migrated: they only held
    // a disposable copy of the feed, which the next online load rebuilds.
    request.onupgradeneeded = () => {
      const database = request.result;
      for (const storeName of [SNAPSHOT_STORE, PHOTO_STORE]) {
        if (database.objectStoreNames.contains(storeName)) {
          database.deleteObjectStore(storeName);
        }
      }
      database.createObjectStore(SNAPSHOT_STORE, { keyPath: "key" });
      database.createObjectStore(PHOTO_STORE, { keyPath: "url" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionToPromise(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

// The app only ever keeps one account's feed on a shared device, so
// overwriting both stores on every save is what guarantees a second user
// can never see the first user's cached reviews or photos.
async function clearStores(database) {
  const transaction = database.transaction([SNAPSHOT_STORE, PHOTO_STORE], "readwrite");
  transaction.objectStore(SNAPSHOT_STORE).clear();
  transaction.objectStore(PHOTO_STORE).clear();
  await transactionToPromise(transaction);
}

export function createOfflineFeedStore({
  isSupported = typeof indexedDB !== "undefined",
} = {}) {
  async function getSnapshot() {
    if (!isSupported) {
      return null;
    }
    const database = await openDatabase();
    const snapshot = await requestToPromise(
      database.transaction(SNAPSHOT_STORE).objectStore(SNAPSHOT_STORE).get(SNAPSHOT_KEY),
    );
    if (!snapshot) {
      return null;
    }

    const storedPhotos = await requestToPromise(
      database.transaction(PHOTO_STORE).objectStore(PHOTO_STORE).getAll(),
    );
    const offlineUrls = new Map(
      storedPhotos.map((photo) => [photo.url, URL.createObjectURL(photo.blob)]),
    );
    const items = snapshot.items.map((item) => withOfflinePhotoUrls(item, offlineUrls));

    return {
      userId: snapshot.userId,
      userHandle: snapshot.userHandle,
      updatedAt: snapshot.updatedAt,
      items,
    };
  }

  async function save({ userId, userHandle, items, fetchPhoto }) {
    if (!isSupported) {
      return;
    }
    const database = await openDatabase();
    await clearStores(database);

    const photoUrls = new Set(
      items.flatMap((item) => activityPhotos(item).map((photo) => photo.content_url)),
    );
    const photoBlobs = [];
    for (const url of photoUrls) {
      try {
        photoBlobs.push({ url, blob: await fetchPhoto(url) });
      } catch {
        // A photo that fails to download only degrades that one offline
        // card; it must not block persisting the rest of the feed.
      }
    }

    const transaction = database.transaction([SNAPSHOT_STORE, PHOTO_STORE], "readwrite");
    transaction.objectStore(SNAPSHOT_STORE).put({
      key: SNAPSHOT_KEY,
      userId,
      userHandle,
      items,
      updatedAt: new Date().toISOString(),
    });
    for (const photo of photoBlobs) {
      transaction.objectStore(PHOTO_STORE).put(photo);
    }
    await transactionToPromise(transaction);
  }

  async function clear() {
    if (!isSupported) {
      return;
    }
    const database = await openDatabase();
    await clearStores(database);
  }

  return Object.freeze({ getSnapshot, save, clear });
}

export const offlineFeedStore = createOfflineFeedStore();
