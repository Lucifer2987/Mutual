import type { PublicProfile, SwipeDirection } from "./types";

export const SYNCED_WINDOW_MS = 10_000;

export interface SyncedDemoWindow {
  profile: PublicProfile;
  startedAt: number;
  expiresAt: number;
}

export function createSyncedWindow(
  profile: PublicProfile,
  nowMs: number = Date.now(),
  durationMs: number = SYNCED_WINDOW_MS,
): SyncedDemoWindow {
  return {
    profile,
    startedAt: nowMs,
    expiresAt: nowMs + durationMs,
  };
}

export function getSyncedRemainingMs(
  window: SyncedDemoWindow | null,
  nowMs: number = Date.now(),
): number {
  if (!window) return 0;
  return Math.max(0, window.expiresAt - nowMs);
}

export function getSyncedRemainingSeconds(
  window: SyncedDemoWindow | null,
  nowMs: number = Date.now(),
): number {
  const remaining = getSyncedRemainingMs(window, nowMs);
  return remaining === 0 ? 0 : Math.ceil(remaining / 1000);
}

export function getSyncedProgress(
  window: SyncedDemoWindow | null,
  nowMs: number = Date.now(),
  durationMs: number = SYNCED_WINDOW_MS,
): number {
  if (!window || durationMs <= 0) return 0;
  const remaining = getSyncedRemainingMs(window, nowMs);
  return Math.max(0, Math.min(1, remaining / durationMs));
}

export function isSyncedWindowActive(
  window: SyncedDemoWindow | null,
  nowMs: number = Date.now(),
): boolean {
  return getSyncedRemainingMs(window, nowMs) > 0;
}

export function nextSyncedWindowOnSwipe(
  direction: SwipeDirection,
  profile: PublicProfile,
  nowMs: number = Date.now(),
  durationMs: number = SYNCED_WINDOW_MS,
): SyncedDemoWindow | null {
  if (direction !== "like") {
    return null;
  }
  return createSyncedWindow(profile, nowMs, durationMs);
}
