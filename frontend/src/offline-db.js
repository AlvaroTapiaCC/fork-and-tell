const DATABASE_NAME = "fork-and-tell-offline";
const DATABASE_VERSION = 1;
const SNAPSHOT_STORE = "feedSnapshot";
const PHOTO_STORE = "feedPhotos";
const SNAPSHOT_KEY = "current";

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(SNAPSHOT_STORE)) {
        database.createObjectStore(SNAPSHOT_STORE, { keyPath: "key" });
      }
      if (!database.objectStoreNames.contains(PHOTO_STORE)) {
        database.createObjectStore(PHOTO_STORE, { keyPath: "id" });
      }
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
  // Object URLs keep their blob alive until revoked; the previous snapshot's
  // URLs are released whenever a new one is read or the copy is cleared.
  let photoObjectUrls = [];

  function revokePhotoUrls() {
    for (const url of photoObjectUrls) {
      URL.revokeObjectURL(url);
    }
    photoObjectUrls = [];
  }

  async function getSnapshot() {
    if (!isSupported) {
      return null;
    }
    revokePhotoUrls();
    const database = await openDatabase();
    const snapshot = await requestToPromise(
      database.transaction(SNAPSHOT_STORE).objectStore(SNAPSHOT_STORE).get(SNAPSHOT_KEY),
    );
    if (!snapshot) {
      return null;
    }

    const items = [];
    for (const item of snapshot.items) {
      const photoRecord = await requestToPromise(
        database.transaction(PHOTO_STORE).objectStore(PHOTO_STORE).get(item.review.photo.id),
      );
      if (photoRecord) {
        const offlinePhotoUrl = URL.createObjectURL(photoRecord.blob);
        photoObjectUrls.push(offlinePhotoUrl);
        items.push({ ...item, offlinePhotoUrl });
      } else {
        items.push(item);
      }
    }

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

    const photoBlobs = [];
    for (const item of items) {
      try {
        const blob = await fetchPhoto(item.review.photo.content_url);
        photoBlobs.push({ id: item.review.photo.id, blob });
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
    revokePhotoUrls();
    const database = await openDatabase();
    await clearStores(database);
  }

  return Object.freeze({ getSnapshot, save, clear });
}
