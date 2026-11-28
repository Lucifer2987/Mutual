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
  consumeTopCard: () => PublicProfile | null;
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
    } catch {
      if (!mountedRef.current || gen !== generationRef.current) return;
      if (isInitial && cardsRef.current.length === 0) {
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
      shouldPrefetch(cards.length, hasMore, isFetchingMore)
    ) {
      void fetchBatch(false);
    }
  }, [cards.length, hasMore, isFetchingMore, isLoading, error, fetchBatch]);

  const consumeTopCard = useCallback((): PublicProfile | null => {
    const current = cardsRef.current;
    if (current.length === 0) return null;
    const [top, ...rest] = current;
    swipedIdsRef.current.add(top.id);
    cardsRef.current = rest;
    setCards(rest);
    return top;
  }, []);

  const retry = useCallback(() => {
    void fetchBatch(cardsRef.current.length === 0);
  }, [fetchBatch]);

  const resetFeed = useCallback(async () => {
    generationRef.current += 1;
    isFetchingRef.current = false;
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
