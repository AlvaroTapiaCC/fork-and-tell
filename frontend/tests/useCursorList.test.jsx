import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, test } from "vitest";

import { LIST_STATUS, useCursorList } from "../src/hooks/useCursorList.js";
import { ApiError } from "../src/services/apiClient.js";

const pages = {
  null: { items: [{ id: 1 }, { id: 2 }], next_cursor: "second" },
  second: { items: [{ id: 3 }], next_cursor: null },
};

test("loads the first page and appends the next one on demand", async () => {
  const fetchPage = ({ cursor }) => Promise.resolve(pages[cursor]);
  const { result } = renderHook(() => useCursorList(fetchPage, []));

  expect(result.current.status).toBe(LIST_STATUS.LOADING);
  await waitFor(() => expect(result.current.status).toBe(LIST_STATUS.READY));
  expect(result.current.items.map((item) => item.id)).toEqual([1, 2]);
  expect(result.current.hasMore).toBe(true);

  await act(() => result.current.loadMore());

  expect(result.current.items.map((item) => item.id)).toEqual([1, 2, 3]);
  expect(result.current.hasMore).toBe(false);
});

test("an error is reported as a state, not thrown", async () => {
  const failure = new ApiError("down", { kind: "network" });
  const { result } = renderHook(() => useCursorList(() => Promise.reject(failure), []));

  await waitFor(() => expect(result.current.status).toBe(LIST_STATUS.ERROR));
  expect(result.current.error).toBe(failure);
});

test("unmounting aborts the request in flight", async () => {
  let receivedSignal;
  const fetchPage = ({ signal }) => {
    receivedSignal = signal;
    return new Promise(() => {});
  };
  const { unmount } = renderHook(() => useCursorList(fetchPage, []));

  unmount();

  expect(receivedSignal.aborted).toBe(true);
});

test("changing the dependencies shows the new list as loading, never the old items", async () => {
  const fetchPage = ({ cursor }) => Promise.resolve(pages[cursor]);
  const { result, rerender } = renderHook(({ term }) => useCursorList(fetchPage, [term]), {
    initialProps: { term: "a" },
  });
  await waitFor(() => expect(result.current.status).toBe(LIST_STATUS.READY));

  rerender({ term: "b" });

  expect(result.current.status).toBe(LIST_STATUS.LOADING);
  expect(result.current.items).toEqual([]);
});

test("refresh keeps the current items on screen until the new page arrives", async () => {
  let resolveRefresh;
  let calls = 0;
  const fetchPage = () => {
    calls += 1;
    if (calls === 1) {
      return Promise.resolve({ items: [{ id: 1 }], next_cursor: null });
    }
    return new Promise((resolve) => {
      resolveRefresh = resolve;
    });
  };
  const { result } = renderHook(() => useCursorList(fetchPage, []));
  await waitFor(() => expect(result.current.status).toBe(LIST_STATUS.READY));

  let refreshing;
  act(() => {
    refreshing = result.current.refresh();
  });
  expect(result.current.status).toBe(LIST_STATUS.READY);
  expect(result.current.items.map((item) => item.id)).toEqual([1]);

  await act(async () => {
    resolveRefresh({ items: [{ id: 2 }, { id: 1 }], next_cursor: null });
    await refreshing;
  });
  expect(result.current.items.map((item) => item.id)).toEqual([2, 1]);
});
