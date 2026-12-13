const relativeTimeFormat = new Intl.RelativeTimeFormat("es", { numeric: "auto" });
const dateTimeFormat = new Intl.DateTimeFormat("es-CL", { dateStyle: "medium", timeStyle: "short" });
const dateFormat = new Intl.DateTimeFormat("es-CL", { dateStyle: "long" });

const TIME_UNITS = [
  { unit: "year", seconds: 365 * 24 * 3600 },
  { unit: "month", seconds: 30 * 24 * 3600 },
  { unit: "week", seconds: 7 * 24 * 3600 },
  { unit: "day", seconds: 24 * 3600 },
  { unit: "hour", seconds: 3600 },
  { unit: "minute", seconds: 60 },
];

export function formatRelativeTime(isoDate, now = new Date()) {
  const elapsedSeconds = (new Date(isoDate).getTime() - now.getTime()) / 1000;
  for (const { unit, seconds } of TIME_UNITS) {
    if (Math.abs(elapsedSeconds) >= seconds) {
      return relativeTimeFormat.format(Math.round(elapsedSeconds / seconds), unit);
    }
  }
  return "hace un momento";
}

export function formatDateTime(isoDate) {
  return dateTimeFormat.format(new Date(isoDate));
}

export function formatDate(isoDate) {
  return dateFormat.format(new Date(isoDate));
}

export function formatHandle(handle) {
  return `@${handle}`;
}

// "1 seguidor", "3 seguidores": the noun agrees with the count.
export function formatCount(count, singular, plural) {
  return `${count} ${count === 1 ? singular : plural}`;
}

// ISO 3166 alpha-2 code to its flag emoji ("CL" → 🇨🇱): each letter maps to a
// regional indicator symbol. Returns "" for anything that is not two letters.
export function flagEmoji(countryCode) {
  if (!/^[A-Za-z]{2}$/.test(countryCode ?? "")) {
    return "";
  }
  return String.fromCodePoint(...[...countryCode.toUpperCase()].map((letter) => 0x1f1a5 + letter.charCodeAt(0)));
}

export function formatDistance(meters) {
  return meters < 1000 ? `${meters} m` : `${(meters / 1000).toFixed(1)} km`;
}

export function initials(name) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");
}

// What the user reads when a request fails: a network failure and a server
// response are different situations and need different advice.
export function errorMessage(error, fallback = "Ocurrió un error inesperado.") {
  if (!error) {
    return fallback;
  }
  if (error.kind === "network") {
    return "Sin conexión con el servidor. Revisa tu conexión e inténtalo de nuevo.";
  }
  if (error.status === 404) {
    return "No encontramos este contenido. Puede que no exista o que sea privado.";
  }
  if (error.status === 413) {
    return "La imagen es demasiado grande.";
  }
  if (error.status >= 500) {
    return "El servidor no pudo responder. Inténtalo de nuevo en unos minutos.";
  }
  return error.message || fallback;
}

// The restaurant summary embedded in an activity carries no cuisine styles.
export function cuisineStyleNames(restaurant) {
  return (restaurant.cuisine_styles ?? []).map((style) => style.name).join(", ");
}
