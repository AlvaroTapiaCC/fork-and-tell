import { useEffect, useRef, useState } from "react";

// How far the finger has to pull, once damped, to trigger a refresh.
export const PULL_THRESHOLD_PX = 64;
const MAX_PULL_PX = 96;
// The indicator follows the finger at half its speed, as native lists do.
const RESISTANCE = 0.5;

// Pull-to-refresh for a page that scrolls the document: a downward drag that
// starts at the very top shows how far it has gone (`pullDistance`) and, past
// the threshold, calls `onRefresh` on release. The document does not bounce
// (see the theme), so the drag never moves the page itself.
export function usePullToRefresh(onRefresh, { disabled = false } = {}) {
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  // The latest callback, read on release without re-attaching the listeners.
  const onRefreshRef = useRef(onRefresh);
  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    if (disabled) {
      return undefined;
    }
    let startY = null;
    let distance = 0;

    const handleStart = (event) => {
      // Only a drag that begins with the page at its top is a pull.
      startY = window.scrollY <= 0 && event.touches.length === 1 ? event.touches[0].clientY : null;
      distance = 0;
    };
    const handleMove = (event) => {
      if (startY === null) {
        return;
      }
      const delta = event.touches[0].clientY - startY;
      if (delta <= 0 || window.scrollY > 0) {
        startY = null;
        setPullDistance(0);
        return;
      }
      distance = Math.min(delta * RESISTANCE, MAX_PULL_PX);
      setPullDistance(distance);
    };
    const handleEnd = async () => {
      if (startY === null) {
        return;
      }
      startY = null;
      setPullDistance(0);
      if (distance < PULL_THRESHOLD_PX) {
        return;
      }
      setIsRefreshing(true);
      try {
        await onRefreshRef.current();
      } finally {
        setIsRefreshing(false);
      }
    };

    window.addEventListener("touchstart", handleStart, { passive: true });
    window.addEventListener("touchmove", handleMove, { passive: true });
    window.addEventListener("touchend", handleEnd);
    window.addEventListener("touchcancel", handleEnd);
    return () => {
      window.removeEventListener("touchstart", handleStart);
      window.removeEventListener("touchmove", handleMove);
      window.removeEventListener("touchend", handleEnd);
      window.removeEventListener("touchcancel", handleEnd);
    };
  }, [disabled]);

  return { pullDistance, isRefreshing };
}
