"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Zap } from "lucide-react";
import { useEffect, useState } from "react";
import {
  getSyncedProgress,
  getSyncedRemainingSeconds,
  isSyncedWindowActive,
  type SyncedDemoWindow,
} from "@/lib/client/synced-demo";

interface SyncedDemoButtonProps {
  windowState: SyncedDemoWindow | null;
  onTrigger: () => void;
  onExpire: () => void;
}

const RING_RADIUS = 10;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function SyncedDemoButton({
  windowState,
  onTrigger,
  onExpire,
}: SyncedDemoButtonProps) {
  const prefersReducedMotion = useReducedMotion();
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!windowState) return;
    setNowMs(Date.now());

    const interval = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (!isSyncedWindowActive(windowState, current)) {
        window.clearInterval(interval);
        onExpire();
      }
    }, 100);

    return () => window.clearInterval(interval);
  }, [windowState, onExpire]);

  const active = isSyncedWindowActive(windowState, nowMs);
  const progress = getSyncedProgress(windowState, nowMs);
  const seconds = getSyncedRemainingSeconds(windowState, nowMs);
  const dashOffset = RING_CIRCUMFERENCE * (1 - progress);

  return (
    <AnimatePresence>
      {active ? (
        <motion.div
          key={windowState?.profile.id ?? "synced-demo"}
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.96 }}
          animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.96 }}
          transition={{ type: "spring", stiffness: 420, damping: 28 }}
          className="mb-2 flex justify-center shrink-0"
        >
          <button
            type="button"
            onClick={onTrigger}
            className="nb-border-sm nb-shadow-sm nb-press-sm nb-focus inline-flex min-h-[38px] items-center gap-2 rounded-full bg-yellow px-3.5 py-1.5 text-xs font-extrabold text-ink"
          >
            <Zap className="h-3.5 w-3.5 fill-pink text-ink stroke-[2.5]" aria-hidden="true" />
            <span>Demo: they swiped right too</span>

            <span className="relative inline-flex h-6 w-6 items-center justify-center" aria-hidden="true">
              <svg className="h-6 w-6 -rotate-90" viewBox="0 0 24 24">
                <circle
                  cx="12"
                  cy="12"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="rgba(17,17,17,0.2)"
                  strokeWidth="2.5"
                />
                <circle
                  cx="12"
                  cy="12"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="#111111"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <span className="absolute text-[9px] font-extrabold leading-none text-ink">
                {seconds}
              </span>
            </span>
          </button>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
