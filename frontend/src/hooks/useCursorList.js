import { useCallback, useEffect, useRef, useState } from "react";

import { isAbortError } from "../services/apiClient.js";

export const LIST_STATUS = Object.freeze({
  LOADING: "loading",
  READY: "ready",
  ERROR: "error",
});

const EMPTY_LIST = { key: null, status: LIST_STATUS.LOADING, items: [], nextCursor: null, error: null };

// Walks a `{ items, next_cursor }` collection. The first page loads when the
// dependencies change; `loadMore` appends the next one. A request still in
// flight is aborted when the list resets or the component unmounts.
//
// The list is stored with the key of the request that produced it; while the
// current key has no answer yet, the list is loading.
export function useCursorList(fetchPage, dependencies) {
  const [reloadCount, setReloadCount] = useState(0);
  const [list, setList] = useState(EMPTY_LIST);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const controllerRef = useRef(null);
  const listKey = JSON.stringify([...dependencies, reloadCount]);

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;
    fetchPage({ cursor: null, signal: controller.signal })
      .then((page) =>
        setList({ key: listKey, status: LIST_STATUS.READY, items: page.items, nextCursor: page.next_cursor, error: null }),
      )
      .catch((error) => {
        if (!isAbortError(error)) {
          setList({ ...EMPTY_LIST, key: listKey, status: LIST_STATUS.ERROR, error });
        }
      });
    return () => controller.abort();
    // The list key already captures the declared dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listKey]);

  const isCurrent = list.key === listKey;

  const loadMore = useCallback(async () => {
    if (!list.nextCursor || isLoadingMore) {
      return;
    }
    setIsLoadingMore(true);
    try {
      const page = await fetchPage({ cursor: list.nextCursor, signal: controllerRef.current.signal });
      setList((current) => ({
        ...current,
        items: [...current.items, ...page.items],
        nextCursor: page.next_cursor,
        error: null,
      }));
    } catch (error) {
      if (!isAbortError(error)) {
        // The error of a later page keeps the items already shown.
        setList((current) => ({ ...current, error }));
      }
    } finally {
      setIsLoadingMore(false);
    }
  }, [fetchPage, list.nextCursor, isLoadingMore]);

  const reload = useCallback(() => setReloadCount((count) => count + 1), []);
  // Fetches the first page again but keeps showing the current items until it
  // arrives (pull-to-refresh), unlike `reload`, which starts from loading. On
  // failure the items stay and the error is thrown to the caller.
  const refresh = useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const page = await fetchPage({ cursor: null, signal: controller.signal });
    setList({ key: listKey, status: LIST_STATUS.READY, items: page.items, nextCursor: page.next_cursor, error: null });
    return page;
  }, [fetchPage, listKey]);
  const setItems = useCallback(
    (update) => setList((current) => ({ ...current, items: update(current.items) })),
    [],
  );

  return {
    items: isCurrent ? list.items : [],
    setItems,
    status: isCurrent ? list.status : LIST_STATUS.LOADING,
    error: isCurrent ? list.error : null,
    hasMore: isCurrent && Boolean(list.nextCursor),
    isLoadingMore,
    loadMore,
    reload,
    refresh,
  };
}
