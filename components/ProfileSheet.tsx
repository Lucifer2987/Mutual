"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { BadgeCheck, MapPin, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef } from "react";
import { getProfilePhotoUrl } from "@/lib/client/profile-photo";
import { formatRelativeTime } from "@/lib/client/time";
import { getPastelFill } from "@/lib/client/tokens";
import type { MatchItem } from "@/lib/client/types";

interface ProfileSheetProps {
  match: MatchItem | null;
  onClose: () => void;
}

export function ProfileSheet({ match, onClose }: ProfileSheetProps) {
  const prefersReducedMotion = useReducedMotion();
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!match) return;
    closeBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [match, onClose]);

  return (
    <AnimatePresence>
      {match ? (
        <motion.div
          key="sheet-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={onClose}
          className="fixed inset-0 z-40 flex items-end justify-center bg-navy/70"
          role="dialog"
          aria-modal="true"
          aria-label={`${match.profile.name}'s profile`}
        >
          <motion.div
            key={match.profile.id}
            initial={prefersReducedMotion ? { opacity: 0 } : { y: "100%" }}
            animate={prefersReducedMotion ? { opacity: 1 } : { y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { y: "100%" }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border-x-[3px] border-t-[3px] border-ink bg-bg p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
          >
            <div className="mb-4 flex items-center justify-between">
              <span className="rounded-full bg-yellow px-3 py-1 text-xs font-extrabold text-ink nb-border-sm">
                Matched {formatRelativeTime(match.matchedAt)}
              </span>

              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                aria-label="Close profile"
                className="nb-border-sm nb-shadow-sm nb-press-sm nb-focus flex h-11 w-11 items-center justify-center rounded-full bg-surface text-ink"
              >
                <X className="h-5 w-5 stroke-[2.5]" aria-hidden="true" />
              </button>
            </div>

            <div className="relative aspect-[3/4] w-full overflow-hidden rounded-2xl bg-pastel-lavender nb-border nb-shadow">
              <Image
                src={getProfilePhotoUrl(match.profile)}
                alt={`${match.profile.name}, ${match.profile.age}`}
                fill
                unoptimized
                sizes="(max-width: 480px) 92vw, 400px"
                className="object-cover object-top"
              />
            </div>

            <div className="mt-4">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-3xl font-extrabold tracking-tight text-ink">
                  {match.profile.name}
                </h2>
                <span className="font-display text-2xl font-bold text-pink">
                  {match.profile.age}
                </span>
                <BadgeCheck
                  className="h-5 w-5 shrink-0 fill-pink text-ink stroke-[2.2]"
                  aria-label="Verified profile"
                />
              </div>

              <div className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-pastel-peach px-2.5 py-0.5 text-xs font-bold text-ink nb-border-sm">
                <MapPin className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
                <span>{match.profile.city}</span>
              </div>

              <p className="mt-3 text-sm font-medium leading-relaxed text-ink/90">
                {match.profile.bio}
              </p>

              <ul className="mt-4 flex flex-wrap gap-2" aria-label="Interests">
                {match.profile.interests.map((interest, idx) => (
                  <li
                    key={interest}
                    className={`rounded-full px-3 py-1 text-xs font-bold text-ink nb-border-sm ${getPastelFill(idx)}`}
                  >
                    {interest}
                  </li>
                ))}
              </ul>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
