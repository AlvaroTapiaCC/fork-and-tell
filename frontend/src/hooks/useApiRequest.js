import { useCallback, useEffect, useState } from "react";

import { isAbortError } from "../services/apiClient.js";

export const REQUEST_STATUS = Object.freeze({
  LOADING: "loading",
  SUCCESS: "success",
  ERROR: "error",
});

// Runs `requestFunction(signal)` whenever its dependencies change, and aborts
// the previous request when they do or when the component unmounts, so a late
// response never overwrites a view that already changed.
//
// Each answer is stored with the key of the request that produced it; while
// the current key has no answer yet, the request is loading.
export function useApiRequest(requestFunction, dependencies) {
  const [reloadCount, setReloadCount] = useState(0);
  const [result, setResult] = useState({ key: null, status: REQUEST_STATUS.LOADING, data: null, error: null });
  const requestKey = JSON.stringify([...dependencies, reloadCount]);

  useEffect(() => {
    const controller = new AbortController();
    requestFunction(controller.signal)
      .then((data) => setResult({ key: requestKey, status: REQUEST_STATUS.SUCCESS, data, error: null }))
      .catch((error) => {
        if (!isAbortError(error)) {
          setResult({ key: requestKey, status: REQUEST_STATUS.ERROR, data: null, error });
        }
      });
    return () => controller.abort();
    // The request key already captures the declared dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey]);

  const reload = useCallback(() => setReloadCount((count) => count + 1), []);
  const updateData = useCallback(
    (update) => setResult((previous) => ({ ...previous, data: update(previous.data) })),
    [],
  );

  const isCurrent = result.key === requestKey;
  return {
    status: isCurrent ? result.status : REQUEST_STATUS.LOADING,
    // Data of a previous key is never shown under the new one: opening
    // another profile must not display the last one while it loads.
    data: isCurrent ? result.data : null,
    error: isCurrent ? result.error : null,
    reload,
    updateData,
  };
}
