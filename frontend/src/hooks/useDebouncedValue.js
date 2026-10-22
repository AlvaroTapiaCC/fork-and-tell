import { useEffect, useState } from "react";

// Searches and the map wait until the user pauses, so a request is not sent
// for every keystroke or every frame of a drag.
export function useDebouncedValue(value, delayMilliseconds = 300) {
  const [debouncedValue, setDebouncedValue] = useState(value);
  useEffect(() => {
    const timeoutId = setTimeout(() => setDebouncedValue(value), delayMilliseconds);
    return () => clearTimeout(timeoutId);
  }, [value, delayMilliseconds]);
  return debouncedValue;
}
