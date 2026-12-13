import { ApiError, errorDetail } from "./apiClient.js";

export const ACCEPTED_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
// Mirrors the backend default MEDIA_MAX_UPLOAD_BYTES so the user learns about
// an oversized file before spending mobile data on uploading it.
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

export function photoValidationError(file) {
  if (!ACCEPTED_PHOTO_TYPES.includes(file.type)) {
    return "Solo se aceptan imágenes JPEG, PNG o WebP.";
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return "La imagen supera el máximo de 10 MB.";
  }
  return null;
}

// fetch() cannot report upload progress, which the statement requires for
// photos, so this one request uses XMLHttpRequest. It keeps the same contract
// as the API client: relative URL, session cookie and ApiError on failure.
export function uploadPhoto(formData, { onProgress = () => {}, signal } = {}) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", "/api/v1/photos");
    request.withCredentials = true;
    request.setRequestHeader("Accept", "application/json");
    request.responseType = "json";

    request.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        resolve(request.response);
        return;
      }
      reject(
        new ApiError(errorDetail(request.response, `HTTP ${request.status}`), {
          kind: "http",
          status: request.status,
          payload: request.response,
        }),
      );
    };
    request.onerror = () =>
      reject(new ApiError("No fue posible conectar con el servidor.", { kind: "network" }));
    request.onabort = () => reject(new DOMException("Upload cancelled", "AbortError"));
    signal?.addEventListener("abort", () => request.abort());

    request.send(formData);
  });
}
