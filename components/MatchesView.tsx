"use client";

import { Heart, MapPin, RotateCw } from "lucide-react";
import Image from "next/image";
import { getProfilePhotoUrl } from "@/lib/client/profile-photo";
import { formatRelativeTime } from "@/lib/client/time";
import { getPastelFill } from "@/lib/client/tokens";
import type { MatchItem } from "@/lib/client/types";

interface MatchesViewProps {
  matches: MatchItem[];
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onSelectMatch: (match: MatchItem) => void;
  onBackToDiscover: () => void;
}

export function MatchesView({
  matches,
  isLoading,
  error,
  onRetry,
  onSelectMatch,
  onBackToDiscover,
}: MatchesViewProps) {
  if (isLoading && matches.length === 0) {
    return (
      <div className="grid grid-cols-2 gap-3.5">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-60 animate-pulse rounded-2xl bg-pastel-lavender/60 nb-border nb-shadow-sm"
          />
        ))}
      </div>
    );
  }

  if (error && matches.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
        <div className="w-full max-w-xs rounded-2xl bg-surface p-6 nb-border nb-shadow">
          <p className="font-display text-xl font-extrabold text-ink">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="nb-border nb-shadow nb-press nb-focus mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-pink px-5 py-2.5 text-sm font-extrabold text-ink"
          >
            <RotateCw className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      </div>
    );
  }

  if (matches.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
        <div className="w-full max-w-xs rounded-2xl bg-pastel-pink p-6 nb-border nb-shadow">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-surface nb-border-sm">
            <Heart className="h-6 w-6 stroke-[2.5] text-ink" aria-hidden="true" />
          </div>
          <h2 className="font-display text-2xl font-extrabold leading-tight text-ink">
            No matches yet.
          </h2>
          <p className="mt-1.5 text-sm font-medium text-ink/80">Keep swiping.</p>
          <button
            type="button"
            onClick={onBackToDiscover}
            className="nb-border nb-shadow nb-press nb-focus mt-5 min-h-[44px] w-full rounded-full bg-pink px-5 py-2.5 text-sm font-extrabold text-ink"
          >
            Back to Discover
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3.5 pb-4">
      {matches.map((item, idx) => (
        <button
          key={item.profile.id}
          type="button"
          onClick={() => onSelectMatch(item)}
          className={`nb-border nb-shadow nb-press nb-focus flex flex-col overflow-hidden rounded-2xl text-left ${getPastelFill(idx)}`}
        >
          <div className="relative aspect-[3/4] w-full border-b-[3px] border-ink bg-surface">
            <Image
              src={getProfilePhotoUrl(item.profile)}
              alt={`${item.profile.name}, ${item.profile.age}`}
              fill
              unoptimized
              sizes="(max-width: 480px) 44vw, 185px"
              className="object-cover object-top"
            />
            <span className="absolute top-2 right-2 rounded-full bg-yellow px-2 py-0.5 text-[11px] font-extrabold text-ink nb-border-sm">
              {formatRelativeTime(item.matchedAt)}
            </span>
          </div>

          <div className="p-2.5">
            <div className="truncate font-display text-base font-extrabold text-ink">
              {item.profile.name}, {item.profile.age}
            </div>
            <div className="mt-0.5 flex items-center gap-1 truncate text-xs font-semibold text-ink/80">
              <MapPin className="h-3 w-3 shrink-0 stroke-[2.5]" aria-hidden="true" />
              <span className="truncate">{item.profile.city}</span>
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}
