"use client";

import { ArrowLeft, Heart, RotateCcw, RotateCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useFeed } from "@/hooks/useFeed";
import { useSwipeQueue } from "@/hooks/useSwipeQueue";
import {
  nextSyncedWindowOnSwipe,
  type SyncedDemoWindow,
} from "@/lib/client/synced-demo";
import type {
  MatchesResponse,
  MatchItem,
  PublicProfile,
  SwipeDirection,
} from "@/lib/client/types";
import { MatchesView } from "./MatchesView";
import { MatchOverlay } from "./MatchOverlay";
import { ProfileSheet } from "./ProfileSheet";
import { SwipeDeck } from "./SwipeDeck";
import { SyncedDemoButton } from "./SyncedDemoButton";
import { SyncedMatchOverlay } from "./SyncedMatchOverlay";
import { Toast } from "./Toast";

const IS_DEV_ENABLED = process.env.NEXT_PUBLIC_ENABLE_DEV === "true";

export function DiscoverView() {
  const [subView, setSubView] = useState<"deck" | "matches">("deck");
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [matchesLoading, setMatchesLoading] = useState<boolean>(false);
  const [matchesError, setMatchesError] = useState<string | null>(null);
  const [selectedMatch, setSelectedMatch] = useState<MatchItem | null>(null);
  const [isResetting, setIsResetting] = useState<boolean>(false);
  const [syncedWindow, setSyncedWindow] = useState<SyncedDemoWindow | null>(null);
  const [syncedDemoProfile, setSyncedDemoProfile] = useState<PublicProfile | null>(null);
  const resettingRef = useRef(false);
  // Only the latest /api/matches request may write state: overlapping fetches (two quick
  // matches, or a reset while one is in flight) can resolve out of order.
  const matchesRequestRef = useRef(0);

  const fetchMatches = useCallback(async () => {
    const requestId = ++matchesRequestRef.current;
    const isLatest = () => requestId === matchesRequestRef.current;
    setMatchesLoading(true);
    setMatchesError(null);
    try {
      const res = await fetch("/api/matches", { cache: "no-store" });
      if (!res.ok) throw new Error(`Matches failed (${res.status})`);
      const data = (await res.json()) as MatchesResponse;
      if (isLatest()) setMatches(data.matches);
    } catch {
      if (isLatest()) setMatchesError("Couldn't load matches.");
    } finally {
      if (isLatest()) setMatchesLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchMatches();
  }, [fetchMatches]);

  useEffect(() => {
    if (subView === "matches") {
      void fetchMatches();
    }
  }, [subView, fetchMatches]);

  const {
    cards,
    hasMore,
    isLoading,
    isFetchingMore,
    error,
    consumeTopCard,
    retry,
    resetFeed,
  } = useFeed();

  const {
    enqueueSwipe,
    currentMatch,
    dismissMatch,
    toastMessage,
    dismissToast,
    resetSwipes,
  } = useSwipeQueue({
    onMatch: () => {
      void fetchMatches();
    },
  });

  const handleSwipe = useCallback(
    (profile: PublicProfile, direction: SwipeDirection) => {
      if (resettingRef.current) return;
      if (!consumeTopCard(profile.id)) return;
      enqueueSwipe(profile.id, direction);
      if (IS_DEV_ENABLED) {
        setSyncedWindow(nextSyncedWindowOnSwipe(direction, profile));
      }
    },
    [consumeTopCard, enqueueSwipe],
  );

  const handleDevReset = useCallback(async () => {
    if (resettingRef.current) return;
    resettingRef.current = true;
    setIsResetting(true);
    try {
      // 1. Drop pending swipes + queued overlays and wait for the in-flight swipe, so no
      //    pre-reset swipe (or match) can land on the server after the wipe.
      await resetSwipes();
      setSelectedMatch(null);
      setSyncedWindow(null);
      setSyncedDemoProfile(null);
      // 2. Wipe server state.
      await fetch("/api/dev/reset", { method: "POST" }).catch(() => null);
      // 3. Re-sync everything from the server (even if the reset failed, so the
      //    client never shows state the server doesn't have).
      await Promise.all([resetFeed(), fetchMatches()]);
    } finally {
      resettingRef.current = false;
      setIsResetting(false);
    }
  }, [resetSwipes, resetFeed, fetchMatches]);

  const isKeyboardEnabled =
    subView === "deck" &&
    currentMatch === null &&
    selectedMatch === null &&
    syncedDemoProfile === null &&
    !isResetting;

  // Deck emptied while the next batch is still loading (fast swiping, slow network):
  // show the skeleton rather than a blank area with no buttons.
  const isRefilling = cards.length === 0 && hasMore && !error && isFetchingMore;

  return (
    <div className="mx-auto flex h-full w-full max-w-md flex-col px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
      <Toast message={toastMessage} onDismiss={dismissToast} />

      {/* Header */}
      <header className="mb-3 flex shrink-0 items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {subView === "matches" ? (
            <button
              type="button"
              onClick={() => setSubView("deck")}
              aria-label="Back to Discover"
              className="nb-border-sm nb-shadow-sm nb-press-sm nb-focus flex min-h-[44px] items-center gap-1.5 rounded-full bg-surface px-3.5 py-2 text-sm font-extrabold text-ink"
            >
              <ArrowLeft className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
              <span>Matches</span>
            </button>
          ) : (
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink">
              Mutual
            </h1>
          )}

          {IS_DEV_ENABLED ? (
            <button
              type="button"
              onClick={() => void handleDevReset()}
              disabled={isResetting}
              className="nb-border-sm nb-focus inline-flex min-h-[32px] items-center gap-1 rounded-full bg-yellow/80 px-2.5 py-1 text-[11px] font-bold text-ink opacity-80 hover:opacity-100 disabled:opacity-40"
            >
              <RotateCcw className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
              <span>{isResetting ? "Resetting…" : "Reset demo"}</span>
            </button>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() =>
            setSubView((prev) => (prev === "deck" ? "matches" : "deck"))
          }
          aria-label={`Matches (${matches.length})`}
          aria-pressed={subView === "matches"}
          className={`nb-border-sm nb-shadow-sm nb-press-sm nb-focus flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-extrabold text-ink ${
            subView === "matches" ? "bg-pink" : "bg-surface"
          }`}
        >
          <Heart className="h-4 w-4 fill-ink stroke-[2.5]" aria-hidden="true" />
          <span>{matches.length}</span>
        </button>
      </header>

      {/* Synced match UI-only prototype trigger (dev only) */}
      {IS_DEV_ENABLED && subView === "deck" ? (
        <SyncedDemoButton
          windowState={syncedWindow}
          onTrigger={() => {
            if (!syncedWindow) return;
            setSyncedDemoProfile(syncedWindow.profile);
            setSyncedWindow(null);
          }}
          onExpire={() => setSyncedWindow(null)}
        />
      ) : null}

      {/* Main Content */}
      <div className="flex flex-1 min-h-0 flex-col">
        {subView === "matches" ? (
          <div className="flex-1 overflow-y-auto pr-0.5">
            <MatchesView
              matches={matches}
              isLoading={matchesLoading}
              error={matchesError}
              onRetry={() => void fetchMatches()}
              onSelectMatch={setSelectedMatch}
              onBackToDiscover={() => setSubView("deck")}
            />
          </div>
        ) : isLoading || isRefilling ? (
          /* First-load skeleton card */
          <div className="flex flex-1 flex-col items-center justify-between gap-4">
            <div className="w-full max-w-[380px] flex-1 min-h-0 max-h-[540px] animate-pulse rounded-2xl bg-pastel-lavender/70 nb-border nb-shadow" />
            <div className="flex items-center gap-6 pb-1">
              <div className="h-16 w-16 rounded-full bg-surface/80 nb-border nb-shadow-sm" />
              <div className="h-16 w-16 rounded-full bg-pastel-pink/80 nb-border nb-shadow-sm" />
            </div>
          </div>
        ) : error && cards.length === 0 ? (
          /* Feed error state */
          <div className="flex flex-1 items-center justify-center">
            <div className="w-full max-w-xs rounded-2xl bg-surface p-6 text-center nb-border nb-shadow">
              <p className="font-display text-xl font-extrabold text-ink">
                {error}
              </p>
              <p className="mt-1.5 text-sm font-medium text-ink/75">
                Check your connection and try again.
              </p>
              <button
                type="button"
                onClick={retry}
                className="nb-border nb-shadow nb-press nb-focus mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-pink px-6 py-2.5 text-sm font-extrabold text-ink"
              >
                <RotateCw className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          </div>
        ) : cards.length === 0 && !hasMore ? (
          /* Empty state */
          <div className="flex flex-1 items-center justify-center">
            <div className="w-full max-w-xs rounded-2xl bg-navy p-7 text-center text-bg nb-border nb-shadow-lg">
              <span className="inline-block -rotate-2 rounded-full bg-yellow px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-ink nb-border-sm">
                Deck complete
              </span>
              <h2 className="mt-4 font-display text-3xl font-extrabold leading-tight">
                You&apos;re all caught up
              </h2>
              <p className="mt-2 text-sm font-medium text-bg/80">
                You&apos;ve seen everyone in Discover for now.
              </p>
              <button
                type="button"
                onClick={() => setSubView("matches")}
                className="nb-border nb-shadow nb-press nb-focus mt-6 min-h-[48px] w-full rounded-full bg-pink px-6 py-3 font-display text-base font-extrabold text-ink hover:bg-pink-hover"
              >
                View matches ({matches.length})
              </button>
            </div>
          </div>
        ) : (
          <SwipeDeck
            cards={cards}
            onSwipe={handleSwipe}
            isKeyboardEnabled={isKeyboardEnabled}
          />
        )}
      </div>

      {/* Match Overlay */}
      <MatchOverlay
        match={currentMatch}
        onKeepSwiping={dismissMatch}
        onViewMatches={() => {
          dismissMatch();
          setSubView("matches");
        }}
      />

      {/* Profile Detail Sheet */}
      <ProfileSheet
        match={selectedMatch}
        onClose={() => setSelectedMatch(null)}
      />

      {/* Synced Match UI-only prototype overlay (dev only) */}
      {IS_DEV_ENABLED ? (
        <SyncedMatchOverlay
          profile={syncedDemoProfile}
          onKeepSwiping={() => setSyncedDemoProfile(null)}
        />
      ) : null}
    </div>
  );
}
