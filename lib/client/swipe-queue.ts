import type {
  MatchItem,
  PublicProfile,
  SwipeDirection,
  SwipeRequest,
  SwipeResponse,
} from "./types";

export const DEFAULT_MAX_INITIAL_RETRIES = 3;
export const DEFAULT_BASE_DELAY_MS = 400;
export const DEFAULT_MAX_BACKOFF_MS = 8000;
export const MAX_EXCLUDE_IDS = 50;
export const PREFETCH_THRESHOLD = 3;

export class NonRetryableSwipeError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "NonRetryableSwipeError";
    this.status = status;
  }
}

export interface SwipeQueueOptions {
  sendSwipe?: (req: SwipeRequest) => Promise<SwipeResponse>;
  sleep?: (ms: number) => Promise<void>;
  maxInitialRetries?: number;
  baseDelayMs?: number;
  maxBackoffMs?: number;
  onMatch?: (match: MatchItem) => void;
  onPersistentFailure?: (item: SwipeRequest) => void;
  onRecovered?: () => void;
  /** Fire-and-forget send that must survive page unload (fetch keepalive). */
  sendKeepalive?: (req: SwipeRequest) => void;
}

function postSwipe(req: SwipeRequest): Promise<Response> {
  return fetch("/api/swipe", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(req),
    // Lets an in-flight swipe complete even if the tab is closed/reloaded mid-request.
    keepalive: true,
  });
}

export function defaultSendKeepalive(req: SwipeRequest): void {
  void postSwipe(req).catch(() => {
    // Page may be gone; nothing to report to.
  });
}

export async function defaultSendSwipe(req: SwipeRequest): Promise<SwipeResponse> {
  const res = await postSwipe(req);

  if (!res.ok) {
    const isClientError = res.status >= 400 && res.status < 500;
    if (isClientError) {
      throw new NonRetryableSwipeError(res.status, `Swipe rejected (${res.status})`);
    }
    throw new Error(`Swipe failed (${res.status})`);
  }

  return (await res.json()) as SwipeResponse;
}

function noop(): void {}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * In-memory FIFO queue for optimistic swipe persistence.
 * Guarantees sequential ordering, exponential backoff retries,
 * and background recovery without ever re-adding swiped cards.
 */
export class SwipeQueue {
  private readonly queue: SwipeRequest[] = [];
  private readonly sendSwipe: (req: SwipeRequest) => Promise<SwipeResponse>;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly maxInitialRetries: number;
  private readonly baseDelayMs: number;
  private readonly maxBackoffMs: number;
  private readonly onMatch?: (match: MatchItem) => void;
  private readonly onPersistentFailure?: (item: SwipeRequest) => void;
  private readonly onRecovered?: () => void;

  private readonly sendKeepalive: (req: SwipeRequest) => void;

  private isProcessing = false;
  private disposed = false;
  /** Bumped by clear(): results of work started in an older epoch are ignored. */
  private epoch = 0;
  private inFlightItem: SwipeRequest | null = null;
  private inFlight: Promise<unknown> | null = null;
  /** Items already sent via keepalive, so repeated hide events don't resend them. */
  private readonly flushed = new WeakSet<SwipeRequest>();

  constructor(options: SwipeQueueOptions = {}) {
    this.sendSwipe = options.sendSwipe ?? defaultSendSwipe;
    this.sendKeepalive = options.sendKeepalive ?? defaultSendKeepalive;
    this.sleep = options.sleep ?? defaultSleep;
    this.maxInitialRetries = options.maxInitialRetries ?? DEFAULT_MAX_INITIAL_RETRIES;
    this.baseDelayMs = options.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;
    this.maxBackoffMs = options.maxBackoffMs ?? DEFAULT_MAX_BACKOFF_MS;
    this.onMatch = options.onMatch;
    this.onPersistentFailure = options.onPersistentFailure;
    this.onRecovered = options.onRecovered;
  }

  enqueue(targetId: string, direction: SwipeDirection): void {
    if (this.disposed) return;
    this.queue.push({ targetId, direction });
    void this.drain();
  }

  get pendingCount(): number {
    return this.queue.length;
  }

  /**
   * Sends every pending swipe with fetch keepalive so it survives the page going away
   * (pagehide / tab hidden / unmount). The item currently in flight is skipped: its
   * request already uses keepalive. If the page stays alive, the normal drain still
   * sends these items again; that's safe because the API is idempotent (a repeat
   * returns the original outcome and never changes state), and the drain's response
   * is what drives onMatch, so no match is reported twice.
   */
  flush(): void {
    if (this.disposed) return;
    for (const item of this.queue) {
      if (item === this.inFlightItem || this.flushed.has(item)) continue;
      this.flushed.add(item);
      this.sendKeepalive(item);
    }
  }

  /**
   * Drops all pending swipes and ignores the outcome of the one in flight (no onMatch,
   * no toasts). Resolves once that in-flight request has settled, so a caller can be
   * sure no older swipe lands on the server after this resolves.
   */
  clear(): Promise<void> {
    this.epoch += 1;
    this.queue.length = 0;
    return this.inFlight ? this.inFlight.then(noop, noop) : Promise.resolve();
  }

  /** Flushes pending swipes (so unmounting never loses them), then stops the queue. */
  dispose(): void {
    this.flush();
    this.disposed = true;
    this.queue.length = 0;
  }

  private async drain(): Promise<void> {
    if (this.isProcessing || this.disposed) return;
    this.isProcessing = true;

    try {
      while (this.queue.length > 0 && !this.disposed) {
        const item = this.queue[0];
        const epoch = this.epoch;
        await this.processItemWithRetry(item, epoch);
        // After clear() the queue was emptied (and may hold new items): don't shift those.
        if (!this.disposed && epoch === this.epoch) {
          this.queue.shift();
        }
      }
    } finally {
      this.isProcessing = false;
    }
  }

  private async processItemWithRetry(item: SwipeRequest, epoch: number): Promise<void> {
    let attempt = 0;
    let notifiedPersistent = false;
    const live = () => !this.disposed && epoch === this.epoch;

    while (live()) {
      try {
        this.inFlightItem = item;
        const pending = this.sendSwipe(item);
        this.inFlight = pending;
        let response: SwipeResponse;
        try {
          response = await pending;
        } finally {
          this.inFlightItem = null;
          this.inFlight = null;
        }
        if (!live()) return;
        if (notifiedPersistent) {
          this.onRecovered?.();
        }
        // Only branch on matched === true; all non-match outcomes are handled identically.
        if (response.matched) {
          this.onMatch?.(response.match);
        }
        return;
      } catch (err) {
        if (err instanceof NonRetryableSwipeError || !live()) {
          return;
        }
        attempt += 1;
        if (attempt >= this.maxInitialRetries && !notifiedPersistent) {
          notifiedPersistent = true;
          this.onPersistentFailure?.(item);
        }
        if (this.disposed) return;

        const exponent = Math.min(attempt - 1, 6);
        const delay = Math.min(this.baseDelayMs * Math.pow(2, exponent), this.maxBackoffMs);
        await this.sleep(delay);
      }
    }
  }
}

/**
 * Filters incoming profiles so neither currently queued nor previously swiped
 * profiles can ever reappear in the UI.
 */
export function dedupeProfiles(
  incoming: readonly PublicProfile[],
  existingIds: ReadonlySet<string>,
  swipedIds: ReadonlySet<string>,
): PublicProfile[] {
  const seen = new Set<string>(existingIds);
  const result: PublicProfile[] = [];

  for (const profile of incoming) {
    if (swipedIds.has(profile.id) || seen.has(profile.id)) {
      continue;
    }
    seen.add(profile.id);
    result.push(profile);
  }

  return result;
}

/**
 * Builds the comma-separated `exclude` query value capped at `maxExclude` (50).
 * Prioritizes profiles currently sitting in the local deck, then the MOST RECENT swiped
 * IDs (swipedIds is in insertion order, oldest first). Older swipes are already persisted
 * and excluded by the server's own anti-join; the recent ones may still be in the swipe
 * queue, so those are the ones the server can't know about yet.
 */
export function buildExcludeParam(
  queuedIds: readonly string[],
  swipedIds: ReadonlySet<string> | readonly string[],
  maxExclude: number = MAX_EXCLUDE_IDS,
): string {
  const combined: string[] = [];
  const seen = new Set<string>();

  for (const id of queuedIds) {
    if (combined.length >= maxExclude) break;
    if (!seen.has(id)) {
      seen.add(id);
      combined.push(id);
    }
  }

  const swipedList = Array.from(swipedIds);
  for (let i = swipedList.length - 1; i >= 0; i--) {
    const id = swipedList[i];
    if (combined.length >= maxExclude) break;
    if (!seen.has(id)) {
      seen.add(id);
      combined.push(id);
    }
  }

  return combined.join(",");
}

/**
 * Returns true when the deck should prefetch the next batch of profiles.
 */
export function shouldPrefetch(
  remainingCount: number,
  hasMore: boolean,
  isFetching: boolean,
): boolean {
  return hasMore && !isFetching && remainingCount <= PREFETCH_THRESHOLD;
}
