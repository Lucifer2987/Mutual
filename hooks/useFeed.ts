"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  buildExcludeParam,
  dedupeProfiles,
  shouldPrefetch,
} from "@/lib/client/swipe-queue";
import type { FeedResponse, PublicProfile } from "@/lib/client/types";

const FEED_LIMIT = 10;

export interface UseFeedResult {
  cards: PublicProfile[];
  hasMore: boolean;
  isLoading: boolean;
  isFetchingMore: boolean;
  error: string | null;
  /** Removes the top card only if it is `expectedId`; returns whether it did. */
  consumeTopCard: (expectedId: string) => boolean;
  retry: () => void;
  resetFeed: () => Promise<void>;
}

export function useFeed(): UseFeedResult {
  const [cards, setCards] = useState<PublicProfile[]>([]);
  const [hasMore, setHasMore] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isFetchingMore, setIsFetchingMore] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const cardsRef = useRef<PublicProfile[]>([]);
  const swipedIdsRef = useRef<Set<string>>(new Set());
  const isFetchingRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);
  const generationRef = useRef<number>(0);
  // Deck size at which the last prefetch failed. Without this, resetting isFetchingMore
  // after a failure re-runs the prefetch effect immediately: a tight retry loop offline.
  // We retry once the deck size changes (next swipe) or via the Retry button.
  const prefetchFailedAtRef = useRef<number | null>(null);

  useEffect(() => {
    cardsRef.current = cards;
  }, [cards]);

  const fetchBatch = useCallback(async (isInitial: boolean) => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    const gen = generationRef.current;

    if (isInitial) {
      setIsLoading(true);
      setError(null);
    } else {
      setIsFetchingMore(true);
    }

    try {
      const queuedIds = cardsRef.current.map((c) => c.id);
      const exclude = buildExcludeParam(queuedIds, swipedIdsRef.current);
      const params = new URLSearchParams({ limit: String(FEED_LIMIT) });
      if (exclude) {
        params.set("exclude", exclude);
      }

      const res = await fetch(`/api/feed?${params.toString()}`, {
        cache: "no-store",
      });

      if (!res.ok) {
        throw new Error(`Feed request failed (${res.status})`);
      }

      const data = (await res.json()) as FeedResponse;
      if (!mountedRef.current || gen !== generationRef.current) return;

      const existingIds = new Set(cardsRef.current.map((c) => c.id));
      const fresh = dedupeProfiles(data.profiles, existingIds, swipedIdsRef.current);

      setCards((prev) => {
        const prevIds = new Set(prev.map((c) => c.id));
        const uniqueFresh = dedupeProfiles(fresh, prevIds, swipedIdsRef.current);
        const next = isInitial ? uniqueFresh : [...prev, ...uniqueFresh];
        cardsRef.current = next;
        return next;
      });
      setHasMore(data.hasMore);
      setError(null);
      prefetchFailedAtRef.current = null;
    } catch {
      if (!mountedRef.current || gen !== generationRef.current) return;
      prefetchFailedAtRef.current = cardsRef.current.length;
      // Initial load or a prefetch: if the deck is empty, show the Retry state, not a blank deck.
      if (cardsRef.current.length === 0) {
        setError("Couldn't load profiles right now.");
      }
    } finally {
      if (mountedRef.current && gen === generationRef.current) {
        isFetchingRef.current = false;
        setIsLoading(false);
        setIsFetchingMore(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void fetchBatch(true);
    return () => {
      mountedRef.current = false;
    };
  }, [fetchBatch]);

  useEffect(() => {
    if (
      !isLoading &&
      !error &&
      prefetchFailedAtRef.current !== cards.length &&
      shouldPrefetch(cards.length, hasMore, isFetchingMore)
    ) {
      void fetchBatch(false);
    }
  }, [cards.length, hasMore, isFetchingMore, isLoading, error, fetchBatch]);

  const consumeTopCard = useCallback((expectedId: string): boolean => {
    const current = cardsRef.current;
    // A swipe animation that finishes after the deck changed (e.g. a demo reset) must
    // not remove a different card or record a swipe for a card that's no longer on top.
    if (current.length === 0 || current[0].id !== expectedId) return false;
    const [top, ...rest] = current;
    swipedIdsRef.current.add(top.id);
    cardsRef.current = rest;
    setCards(rest);
    return true;
  }, []);

  const retry = useCallback(() => {
    prefetchFailedAtRef.current = null;
    void fetchBatch(cardsRef.current.length === 0);
  }, [fetchBatch]);

  const resetFeed = useCallback(async () => {
    generationRef.current += 1;
    isFetchingRef.current = false;
    prefetchFailedAtRef.current = null;
    swipedIdsRef.current.clear();
    cardsRef.current = [];
    setCards([]);
    setHasMore(true);
    setError(null);
    await fetchBatch(true);
  }, [fetchBatch]);

  return {
    cards,
    hasMore,
    isLoading,
    isFetchingMore,
    error,
    consumeTopCard,
    retry,
    resetFeed,
  };
}
