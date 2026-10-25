import { act, renderHook } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import { PULL_THRESHOLD_PX, usePullToRefresh } from "../src/hooks/usePullToRefresh.js";

function touch(type, clientY) {
  const event = new Event(type);
  event.touches = clientY === undefined ? [] : [{ clientY }];
  window.dispatchEvent(event);
}

function drag(distance) {
  act(() => touch("touchstart", 100));
  act(() => touch("touchmove", 100 + distance));
}

test("a long enough pull from the top refreshes on release", async () => {
  const onRefresh = vi.fn(() => Promise.resolve());
  const { result } = renderHook(() => usePullToRefresh(onRefresh));

  drag(PULL_THRESHOLD_PX * 3);
  expect(result.current.pullDistance).toBeGreaterThanOrEqual(PULL_THRESHOLD_PX);
  await act(async () => touch("touchend"));

  expect(onRefresh).toHaveBeenCalledTimes(1);
  expect(result.current.pullDistance).toBe(0);
});

test("a short pull does nothing", async () => {
  const onRefresh = vi.fn(() => Promise.resolve());
  renderHook(() => usePullToRefresh(onRefresh));

  drag(PULL_THRESHOLD_PX / 2);
  await act(async () => touch("touchend"));

  expect(onRefresh).not.toHaveBeenCalled();
});

test("while disabled (offline) a pull never refreshes", async () => {
  const onRefresh = vi.fn(() => Promise.resolve());
  renderHook(() => usePullToRefresh(onRefresh, { disabled: true }));

  drag(PULL_THRESHOLD_PX * 3);
  await act(async () => touch("touchend"));

  expect(onRefresh).not.toHaveBeenCalled();
});
