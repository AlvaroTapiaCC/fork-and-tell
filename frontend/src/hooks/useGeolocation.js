import { useCallback, useState } from "react";

export const GEOLOCATION_STATUS = Object.freeze({
  IDLE: "idle",
  LOCATING: "locating",
  LOCATED: "located",
  DENIED: "denied",
  UNAVAILABLE: "unavailable",
});

const PERMISSION_DENIED_CODE = 1;

// The position is only requested from an explicit user action. A denied
// permission is a normal state the screens must keep working with.
export function useGeolocation() {
  const [status, setStatus] = useState(GEOLOCATION_STATUS.IDLE);
  const [position, setPosition] = useState(null);

  const requestPosition = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setStatus(GEOLOCATION_STATUS.UNAVAILABLE);
      return;
    }
    setStatus(GEOLOCATION_STATUS.LOCATING);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setPosition({ lat: coords.latitude, lng: coords.longitude });
        setStatus(GEOLOCATION_STATUS.LOCATED);
      },
      (error) => {
        setStatus(error.code === PERMISSION_DENIED_CODE ? GEOLOCATION_STATUS.DENIED : GEOLOCATION_STATUS.UNAVAILABLE);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }, []);

  return { status, position, requestPosition };
}
