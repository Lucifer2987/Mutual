"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Sparkles, Zap } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef } from "react";
import { getProfilePhotoUrl } from "@/lib/client/profile-photo";
import type { PublicProfile } from "@/lib/client/types";

interface SyncedMatchOverlayProps {
  profile: PublicProfile | null;
  onKeepSwiping: () => void;
}

export function SyncedMatchOverlay({
  profile,
  onKeepSwiping,
}: SyncedMatchOverlayProps) {
  const prefersReducedMotion = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement>(null);
  const keepSwipingBtnRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!profile) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    keepSwipingBtnRef.current?.focus();

    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(200);
    }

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
  }, [profile, onKeepSwiping]);

  return (
    <AnimatePresence>
      {profile ? (
        <motion.div
          key={profile.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/95 p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="synced-match-heading"
          ref={dialogRef}
        >
          {/* Corner DEMO sticker */}
          <span className="absolute top-[max(1rem,env(safe-area-inset-top))] right-4 rotate-3 rounded-full bg-pastel-mint px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-ink nb-border-sm nb-shadow-sm">
            DEMO
          </span>

          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: 16 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 12 }}
            transition={{ type: "spring", stiffness: 360, damping: 26 }}
            className="flex w-full max-w-sm flex-col items-center text-center"
          >
            <div className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-yellow px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-ink nb-border-sm nb-shadow-sm -rotate-2">
              <span>⚡ SYNCED</span>
            </div>

            <h2
              id="synced-match-heading"
              className="font-display text-4xl sm:text-5xl font-extrabold leading-[0.98] tracking-tight text-bg"
            >
              You both swiped right at the same moment
            </h2>

            <p className="mt-3 text-sm font-medium text-bg/85">
              You and <span className="font-bold text-yellow">{profile.name}</span> hit like in sync.
            </p>

            {/* Two tilted bordered photo frames + lightning/spark animation */}
            <div className="relative my-8 flex items-center justify-center">
              <div className="relative h-36 w-28 -rotate-6 overflow-hidden rounded-2xl bg-pastel-lavender nb-border nb-shadow-lg flex flex-col items-center justify-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-pink font-display text-xl font-extrabold text-ink nb-border-sm">
                  You
                </div>
                <span className="mt-2 text-xs font-extrabold uppercase tracking-wide text-ink">
                  Me
                </span>
              </div>

              {/* Center lightning & spark burst */}
              <motion.div
                aria-hidden="true"
                animate={
                  prefersReducedMotion
                    ? undefined
                    : { scale: [1, 1.18, 1], rotate: [-6, 6, -6] }
                }
                transition={
                  prefersReducedMotion
                    ? undefined
                    : { duration: 1.1, repeat: Infinity, ease: "easeInOut" }
                }
                className="relative z-10 -mx-3 flex h-12 w-12 items-center justify-center rounded-full bg-yellow text-ink nb-border nb-shadow-sm"
              >
                <Zap className="h-6 w-6 fill-pink stroke-[2.5]" />
              </motion.div>

              <motion.div
                aria-hidden="true"
                animate={
                  prefersReducedMotion
                    ? undefined
                    : { y: [-2, -6, -2], opacity: [0.85, 1, 0.85] }
                }
                transition={
                  prefersReducedMotion
                    ? undefined
                    : { duration: 1.4, repeat: Infinity, ease: "easeInOut" }
                }
                className="absolute -top-4 left-1/2 -translate-x-1/2 text-yellow"
              >
                <Sparkles className="h-5 w-5 stroke-[2.5]" />
              </motion.div>

              <div className="relative h-40 w-32 rotate-6 overflow-hidden rounded-2xl bg-pastel-pink nb-border nb-shadow-lg">
                <Image
                  src={getProfilePhotoUrl(profile)}
                  alt={profile.name}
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
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
