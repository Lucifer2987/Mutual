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
