import { useEffect, useRef, useState } from "react";

import { photoValidationError, uploadPhoto } from "../services/photoUpload.js";

// Photos the user picked, each with its preview, validation error and upload
// progress. Every photo travels in its own request; when several belong to
// one act they share an `upload_group`, so a failure only repeats that one.
export function usePhotoUploads({ maxFiles = 1 } = {}) {
  const [entries, setEntries] = useState([]);
  // Preview URLs hold the file in memory until they are revoked.
  const previewUrlsRef = useRef(new Set());

  useEffect(() => {
    const previewUrls = previewUrlsRef.current;
    return () => previewUrls.forEach((previewUrl) => URL.revokeObjectURL(previewUrl));
  }, []);

  function createPreviewUrl(file) {
    const previewUrl = URL.createObjectURL(file);
    previewUrlsRef.current.add(previewUrl);
    return previewUrl;
  }

  function updateEntry(entryId, changes) {
    setEntries((current) => current.map((entry) => (entry.id === entryId ? { ...entry, ...changes } : entry)));
  }

  function addFiles(fileList) {
    const newEntries = Array.from(fileList).map((file) => ({
      id: crypto.randomUUID(),
      file,
      previewUrl: createPreviewUrl(file),
      error: photoValidationError(file),
      progress: 0,
      uploadedPhoto: null,
    }));
    setEntries((current) => [...current, ...newEntries].slice(0, maxFiles));
  }

  function removeEntry(entryId) {
    const removedEntry = entries.find((entry) => entry.id === entryId);
    if (removedEntry) {
      URL.revokeObjectURL(removedEntry.previewUrl);
      previewUrlsRef.current.delete(removedEntry.previewUrl);
    }
    setEntries((current) => current.filter((entry) => entry.id !== entryId));
  }

  // Uploads every photo not uploaded yet and resolves with all the created
  // photos. Already uploaded ones are kept, so retrying after a failure does
  // not publish them twice.
  async function uploadAll({ restaurantId, kind, visibility, dishName, caption }) {
    const uploadGroup = entries.length > 1 ? crypto.randomUUID() : null;
    const uploadedPhotos = [];
    for (const entry of entries) {
      if (entry.uploadedPhoto) {
        uploadedPhotos.push(entry.uploadedPhoto);
        continue;
      }
      const formData = new FormData();
      formData.append("restaurant_id", restaurantId);
      formData.append("kind", kind);
      formData.append("visibility", visibility);
      if (dishName) {
        formData.append("dish_name", dishName);
      }
      if (caption) {
        formData.append("caption", caption);
      }
      if (uploadGroup) {
        formData.append("upload_group", entry.uploadGroup ?? uploadGroup);
      }
      formData.append("photo", entry.file);

      updateEntry(entry.id, { error: null, progress: 0, uploadGroup: entry.uploadGroup ?? uploadGroup });
      try {
        const photo = await uploadPhoto(formData, {
          onProgress: (progress) => updateEntry(entry.id, { progress }),
        });
        updateEntry(entry.id, { progress: 100, uploadedPhoto: photo });
        uploadedPhotos.push(photo);
      } catch (error) {
        updateEntry(entry.id, { error: "No se pudo subir esta foto." });
        throw error;
      }
    }
    return uploadedPhotos;
  }

  const hasInvalidFile = entries.some((entry) => entry.error && !entry.uploadedPhoto);
  return { entries, addFiles, removeEntry, uploadAll, hasInvalidFile, canAddMore: entries.length < maxFiles };
}
