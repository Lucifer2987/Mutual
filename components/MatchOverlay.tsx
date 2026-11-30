"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Sparkles } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef } from "react";
import { getProfilePhotoUrl } from "@/lib/client/profile-photo";
import type { MatchItem } from "@/lib/client/types";

interface MatchOverlayProps {
  match: MatchItem | null;
  onKeepSwiping: () => void;
  onViewMatches: () => void;
}

export function MatchOverlay({
  match,
  onKeepSwiping,
  onViewMatches,
}: MatchOverlayProps) {
  const prefersReducedMotion = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement>(null);
  const keepSwipingBtnRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!match) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    keepSwipingBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onKeepSwiping();
        return;
      }

      if (e.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [match, onKeepSwiping]);

  return (
    <AnimatePresence>
      {match ? (
        <motion.div
          key={match.profile.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/95 p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="match-heading"
          ref={dialogRef}
        >
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: 16 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 12 }}
            transition={{ type: "spring", stiffness: 360, damping: 26 }}
            className="flex w-full max-w-sm flex-col items-center text-center"
          >
            <div className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-yellow px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-ink nb-border-sm nb-shadow-sm -rotate-2">
              <Sparkles className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
              <span>Mutual crush</span>
            </div>

            <h2
              id="match-heading"
              className="font-display text-5xl font-extrabold leading-[0.95] tracking-tight text-bg"
            >
              It&apos;s a match!
            </h2>

            <p className="mt-3 text-sm font-medium text-bg/85">
              You and <span className="font-bold text-yellow">{match.profile.name}</span> both
              liked each other.
            </p>

            {/* Two tilted bordered photo frames */}
            <div className="my-8 flex items-center justify-center">
              <div className="relative h-36 w-28 -rotate-6 overflow-hidden rounded-2xl bg-pastel-lavender nb-border nb-shadow-lg flex flex-col items-center justify-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-pink font-display text-xl font-extrabold text-ink nb-border-sm">
                  You
                </div>
                <span className="mt-2 text-xs font-extrabold uppercase tracking-wide text-ink">
                  Me
                </span>
              </div>

              <div className="relative -ml-4 h-40 w-32 rotate-6 overflow-hidden rounded-2xl bg-pastel-pink nb-border nb-shadow-lg">
                <Image
                  src={getProfilePhotoUrl(match.profile)}
                  alt={match.profile.name}
                  fill
                  unoptimized
                  sizes="128px"
                  className="object-cover object-top"
                />
              </div>
            </div>

            <div className="flex w-full flex-col gap-3">
              <button
                ref={keepSwipingBtnRef}
                type="button"
                onClick={onKeepSwiping}
                className="nb-border nb-shadow nb-press nb-focus min-h-[50px] w-full rounded-full bg-pink px-6 py-3 font-display text-base font-extrabold text-ink hover:bg-pink-hover"
              >
                Keep swiping
              </button>

              <button
                type="button"
                onClick={onViewMatches}
                className="nb-border nb-shadow nb-press nb-focus min-h-[50px] w-full rounded-full bg-surface px-6 py-3 font-display text-base font-extrabold text-ink hover:bg-pastel-mint"
              >
                View matches
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
