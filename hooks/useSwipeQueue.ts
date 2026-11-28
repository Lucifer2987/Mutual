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
    return () => {
      queue.dispose();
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

  return {
    enqueueSwipe,
    currentMatch: matchQueue[0] ?? null,
    dismissMatch,
    toastMessage,
    dismissToast,
  };
}
