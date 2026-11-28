"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SwipeQueue } from "@/lib/client/swipe-queue";
import type { MatchItem, SwipeDirection } from "@/lib/client/types";

export interface UseSwipeQueueOptions {
  onMatch?: (match: MatchItem) => void;
}

export interface UseSwipeQueueResult {
  enqueueSwipe: (targetId: string, direction: SwipeDirection) => void;
  currentMatch: MatchItem | null;
  dismissMatch: () => void;
  toastMessage: string | null;
  dismissToast: () => void;
  /** Drops pending swipes + queued overlays/toast; resolves when the in-flight swipe settled. */
  resetSwipes: () => Promise<void>;
}

export function useSwipeQueue(
  options: UseSwipeQueueOptions = {},
): UseSwipeQueueResult {
  const [matchQueue, setMatchQueue] = useState<MatchItem[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const onMatchRef = useRef(options.onMatch);

  useEffect(() => {
    onMatchRef.current = options.onMatch;
  }, [options.onMatch]);

  const queueRef = useRef<SwipeQueue | null>(null);

  useEffect(() => {
    const queue = new SwipeQueue({
      onMatch: (match) => {
        setMatchQueue((prev) => [...prev, match]);
        onMatchRef.current?.(match);
      },
      onPersistentFailure: () => {
        setToastMessage("Couldn't save that swipe. Retrying…");
      },
      onRecovered: () => {
        setToastMessage(null);
      },
    });
    queueRef.current = queue;

    // The queue lives in memory: if the tab is hidden, closed or reloaded before the
    // POSTs finish, send what's pending with fetch keepalive so no swipe is lost.
    // (pagehide covers bfcache/unload; "hidden" is the last reliable event on mobile.)
    const flush = () => queue.flush();
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") queue.flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      queue.dispose(); // flushes pending swipes first (e.g. switching to the Home tab)
      queueRef.current = null;
    };
  }, []);

  const enqueueSwipe = useCallback(
    (targetId: string, direction: SwipeDirection) => {
      queueRef.current?.enqueue(targetId, direction);
    },
    [],
  );

  const dismissMatch = useCallback(() => {
    setMatchQueue((prev) => prev.slice(1));
  }, []);

  const dismissToast = useCallback(() => {
    setToastMessage(null);
  }, []);

  const resetSwipes = useCallback(async () => {
    setMatchQueue([]);
    setToastMessage(null);
    await queueRef.current?.clear();
  }, []);

  return {
    enqueueSwipe,
    currentMatch: matchQueue[0] ?? null,
    dismissMatch,
    toastMessage,
    dismissToast,
    resetSwipes,
  };
}
