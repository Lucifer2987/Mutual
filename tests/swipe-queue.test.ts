import { describe, expect, it, vi } from "vitest";
import {
  buildExcludeParam,
  dedupeProfiles,
  NonRetryableSwipeError,
  shouldPrefetch,
  SwipeQueue,
} from "@/lib/client/swipe-queue";
import type { PublicProfile, SwipeRequest, SwipeResponse } from "@/lib/client/types";

function makeProfile(id: string): PublicProfile {
  return {
    id,
    name: `User ${id}`,
    age: 22,
    photoUrl: `https://picsum.photos/seed/${id}/600/800`,
    bio: "Bio",
    city: "Mumbai",
    interests: ["music"],
  };
}

describe("SwipeQueue", () => {
  it("executes rapid swipes strictly in FIFO order", async () => {
    const order: string[] = [];
    const sendSwipe = vi.fn(async (req: SwipeRequest): Promise<SwipeResponse> => {
      // First request takes longer than later ones to prove sequential FIFO execution.
      if (req.targetId === "u_1") {
        await new Promise((r) => setTimeout(r, 25));
      }
      order.push(`${req.targetId}:${req.direction}`);
      return { matched: false };
    });

    const queue = new SwipeQueue({
      sendSwipe,
      sleep: async () => {},
    });

    queue.enqueue("u_1", "like");
    queue.enqueue("u_2", "pass");
    queue.enqueue("u_3", "like");

    await vi.waitFor(() => {
      expect(order).toEqual(["u_1:like", "u_2:pass", "u_3:like"]);
    });
    expect(queue.pendingCount).toBe(0);
  });

  it("retries with exponential backoff and triggers persistent failure after 3 tries, then recovers", async () => {
    const delays: number[] = [];
    let attempts = 0;
    const onPersistentFailure = vi.fn();
    const onRecovered = vi.fn();
    const onMatch = vi.fn();

    const sendSwipe = vi.fn(async (req: SwipeRequest): Promise<SwipeResponse> => {
      attempts += 1;
      if (attempts <= 4) {
        throw new Error("Network timeout");
      }
      return {
        matched: true,
        match: { profile: makeProfile(req.targetId), matchedAt: "2026-11-28T00:00:00.000Z" },
      };
    });

    const queue = new SwipeQueue({
      sendSwipe,
      sleep: async (ms) => {
        delays.push(ms);
      },
      maxInitialRetries: 3,
      baseDelayMs: 100,
      maxBackoffMs: 1000,
      onPersistentFailure,
      onRecovered,
      onMatch,
    });

    queue.enqueue("u_42", "like");

    await vi.waitFor(() => {
      expect(onMatch).toHaveBeenCalledTimes(1);
    });

    expect(attempts).toBe(5);
    expect(delays).toEqual([100, 200, 400, 800]);
    expect(onPersistentFailure).toHaveBeenCalledTimes(1);
    expect(onRecovered).toHaveBeenCalledTimes(1);
    expect(queue.pendingCount).toBe(0);
  });

  it("does not retry non-retryable 4xx errors", async () => {
    const sendSwipe = vi.fn(async (): Promise<SwipeResponse> => {
      throw new NonRetryableSwipeError(404, "Profile not found");
    });
    const onPersistentFailure = vi.fn();

    const queue = new SwipeQueue({
      sendSwipe,
      sleep: async () => {},
      onPersistentFailure,
    });

    queue.enqueue("u_missing", "pass");

    await vi.waitFor(() => {
      expect(queue.pendingCount).toBe(0);
    });
    expect(sendSwipe).toHaveBeenCalledTimes(1);
    expect(onPersistentFailure).not.toHaveBeenCalled();
  });
});

/** A sendSwipe whose responses the test resolves by hand. */
function controllableSend() {
  const calls: { req: SwipeRequest; resolve: (r: SwipeResponse) => void }[] = [];
  const sendSwipe = vi.fn(
    (req: SwipeRequest) =>
      new Promise<SwipeResponse>((resolve) => calls.push({ req, resolve })),
  );
  return { calls, sendSwipe };
}

const MATCH = {
  profile: makeProfile("u_1"),
  matchedAt: "2026-11-28T00:00:00.000Z",
};

describe("SwipeQueue unload safety", () => {
  it("flush() keepalive-sends every pending swipe except the one already in flight, once each", async () => {
    const { calls, sendSwipe } = controllableSend();
    const sendKeepalive = vi.fn();
    const queue = new SwipeQueue({ sendSwipe, sendKeepalive, sleep: async () => {} });

    queue.enqueue("u_1", "like"); // goes in flight immediately (its fetch uses keepalive)
    queue.enqueue("u_2", "pass");
    queue.enqueue("u_3", "like");
    await vi.waitFor(() => expect(calls).toHaveLength(1));

    queue.flush(); // e.g. visibilitychange -> hidden
    queue.flush(); // then pagehide: must not resend
    expect(sendKeepalive.mock.calls.map(([r]) => r)).toEqual([
      { targetId: "u_2", direction: "pass" },
      { targetId: "u_3", direction: "like" },
    ]);
  });

  it("flush() covers an item that is waiting in retry backoff", async () => {
    const sendKeepalive = vi.fn();
    let releaseSleep!: () => void;
    const queue = new SwipeQueue({
      sendSwipe: async () => {
        throw new Error("offline");
      },
      sendKeepalive,
      sleep: () => new Promise<void>((r) => (releaseSleep = r)),
    });
    queue.enqueue("u_1", "like");
    await vi.waitFor(() => expect(releaseSleep).toBeTypeOf("function"));

    queue.flush();
    expect(sendKeepalive).toHaveBeenCalledWith({ targetId: "u_1", direction: "like" });
    queue.dispose();
    releaseSleep();
  });

  it("dispose() (unmount, e.g. switching tabs) flushes pending swipes instead of dropping them", async () => {
    const { calls, sendSwipe } = controllableSend();
    const sendKeepalive = vi.fn();
    const queue = new SwipeQueue({ sendSwipe, sendKeepalive });
    queue.enqueue("u_1", "like");
    queue.enqueue("u_2", "pass");
    await vi.waitFor(() => expect(calls).toHaveLength(1));

    queue.dispose();
    expect(sendKeepalive).toHaveBeenCalledTimes(1);
    expect(sendKeepalive).toHaveBeenCalledWith({ targetId: "u_2", direction: "pass" });
  });

  it("a flushed item still drains normally if the page stays alive, and reports its match once", async () => {
    const { calls, sendSwipe } = controllableSend();
    const onMatch = vi.fn();
    const queue = new SwipeQueue({ sendSwipe, sendKeepalive: vi.fn(), onMatch });
    queue.enqueue("u_0", "pass");
    queue.enqueue("u_1", "like");
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    queue.flush();

    calls[0].resolve({ matched: false });
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    calls[1].resolve({ matched: true, match: MATCH });
    await vi.waitFor(() => expect(queue.pendingCount).toBe(0));
    expect(onMatch).toHaveBeenCalledTimes(1);
  });
});

describe("SwipeQueue.clear (demo reset)", () => {
  it("drops pending swipes, ignores the in-flight result, and resolves only after it settles", async () => {
    const { calls, sendSwipe } = controllableSend();
    const onMatch = vi.fn();
    const queue = new SwipeQueue({ sendSwipe, onMatch, sleep: async () => {} });
    queue.enqueue("u_1", "like");
    queue.enqueue("u_2", "like");
    await vi.waitFor(() => expect(calls).toHaveLength(1));

    let cleared = false;
    const done = queue.clear().then(() => (cleared = true));
    await Promise.resolve();
    expect(cleared).toBe(false); // still waiting on the in-flight request

    calls[0].resolve({ matched: true, match: MATCH });
    await done;
    expect(onMatch).not.toHaveBeenCalled(); // no overlay from a pre-reset swipe
    expect(queue.pendingCount).toBe(0);
    expect(calls).toHaveLength(1); // u_2 was never sent

    // The queue keeps working after a clear.
    queue.enqueue("u_3", "pass");
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1].req).toEqual({ targetId: "u_3", direction: "pass" });
  });
});

describe("dedupeProfiles", () => {
  it("drops profiles already in queue, already swiped, or duplicated in payload", () => {
    const existing = new Set(["u_1", "u_2"]);
    const swiped = new Set(["u_3"]);
    const incoming = [
      makeProfile("u_1"),
      makeProfile("u_3"),
      makeProfile("u_4"),
      makeProfile("u_4"),
      makeProfile("u_5"),
    ];

    const result = dedupeProfiles(incoming, existing, swiped);
    expect(result.map((p) => p.id)).toEqual(["u_4", "u_5"]);
  });
});

describe("buildExcludeParam", () => {
  it("combines queued and swiped ids without duplicates and caps at 50", () => {
    const queued = ["u_1", "u_2"];
    const swiped = Array.from({ length: 60 }, (_, i) => `u_${i + 1}`);
    const exclude = buildExcludeParam(queued, swiped, 50);
    const parts = exclude.split(",");
    expect(parts).toHaveLength(50);
    expect(parts[0]).toBe("u_1");
    expect(parts[1]).toBe("u_2");
    expect(new Set(parts).size).toBe(50);
  });

  it("keeps the most recently swiped ids when over the cap (those may not be persisted yet)", () => {
    const queued = Array.from({ length: 10 }, (_, i) => `deck_${i}`);
    const swiped = new Set(Array.from({ length: 80 }, (_, i) => `s_${i}`)); // s_79 = newest
    const parts = buildExcludeParam(queued, swiped, 50).split(",");
    expect(parts.slice(0, 10)).toEqual(queued);
    expect(parts.slice(10)).toEqual(Array.from({ length: 40 }, (_, i) => `s_${79 - i}`));
    expect(parts).not.toContain("s_0");
  });
});

describe("shouldPrefetch", () => {
  it("triggers when 3 or fewer cards remain, hasMore is true, and not already fetching", () => {
    expect(shouldPrefetch(4, true, false)).toBe(false);
    expect(shouldPrefetch(3, true, false)).toBe(true);
    expect(shouldPrefetch(0, true, false)).toBe(true);
    expect(shouldPrefetch(2, false, false)).toBe(false);
    expect(shouldPrefetch(2, true, true)).toBe(false);
  });
});
