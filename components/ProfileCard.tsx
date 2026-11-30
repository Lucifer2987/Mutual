"use client";

import { motion, type MotionValue } from "framer-motion";
import { BadgeCheck, MapPin } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { getProfilePhotoUrl } from "@/lib/client/profile-photo";
import { getPastelFill } from "@/lib/client/tokens";
import type { PublicProfile } from "@/lib/client/types";

export const PROFILE_CARD_IMAGE_SIZES = "(max-width: 480px) 92vw, 400px";

const BLUR_DATA_URL =
  "data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 3 4'%3E%3Crect width='3' height='4' fill='%23E5DEFF'/%3E%3C/svg%3E";

interface ProfileCardProps {
  profile: PublicProfile;
  likeOpacity?: MotionValue<number> | number;
  passOpacity?: MotionValue<number> | number;
  priority?: boolean;
}

export function ProfileCard({
  profile,
  likeOpacity = 0,
  passOpacity = 0,
  priority = false,
}: ProfileCardProps) {
  const primaryPhoto = getProfilePhotoUrl(profile);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const imgSrc = failedUrl === primaryPhoto ? profile.photoUrl : primaryPhoto;

  return (
    <article className="relative flex h-full w-full flex-col overflow-hidden rounded-2xl bg-surface nb-border nb-shadow select-none">
      {/* Photo container (~3:4) */}
      <div className="relative flex-1 min-h-0 w-full bg-pastel-lavender">
        <Image
          src={imgSrc}
          alt={`${profile.name}, ${profile.age}`}
          fill
          unoptimized
          priority={priority}
          sizes="(max-width: 480px) 92vw, 400px"
          placeholder="blur"
          blurDataURL={BLUR_DATA_URL}
          onError={() => {
            if (failedUrl !== primaryPhoto) {
              setFailedUrl(primaryPhoto);
            }
          }}
          className="object-cover object-top pointer-events-none"
          draggable={false}
        />

        {/* Dark gradient behind text on photo for contrast */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/85 via-black/35 to-transparent"
        />

        {/* LIKE stamp (left — stays visible when dragging right) */}
        <motion.div
          style={{ opacity: likeOpacity }}
          aria-hidden="true"
          className="pointer-events-none absolute top-5 left-5 -rotate-12 rounded-xl bg-pink px-4 py-1.5 font-display text-2xl font-extrabold tracking-wider text-ink nb-border nb-shadow-sm"
        >
          LIKE
        </motion.div>

        {/* PASS stamp (right — stays visible when dragging left) */}
        <motion.div
          style={{ opacity: passOpacity }}
          aria-hidden="true"
          className="pointer-events-none absolute top-5 right-5 rotate-12 rounded-xl bg-ink px-4 py-1.5 font-display text-2xl font-extrabold tracking-wider text-bg nb-border nb-shadow-sm"
        >
          PASS
        </motion.div>

        {/* Overlay identity & bio (Bumble/Tinder style) */}
        <div className="absolute inset-x-0 bottom-0 p-4 text-white">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-3xl font-extrabold leading-none tracking-tight">
              {profile.name}
            </h2>
            <span className="font-display text-2xl font-bold leading-none text-yellow">
              {profile.age}
            </span>
            <BadgeCheck
              className="h-5 w-5 shrink-0 fill-pink text-ink stroke-[2.2]"
              aria-label="Verified profile"
            />
          </div>

          <div className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-yellow px-2.5 py-0.5 text-xs font-bold text-ink nb-border-sm">
            <MapPin className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
            <span>{profile.city}</span>
          </div>

          <p className="mt-2 line-clamp-2 text-sm font-medium leading-snug text-white/95">
            {profile.bio}
          </p>
        </div>
      </div>

      {/* Interest chips */}
      <div className="shrink-0 border-t-[3px] border-ink bg-bg px-3.5 py-3">
        <ul className="flex flex-wrap gap-1.5" aria-label="Interests">
          {profile.interests.map((interest, idx) => (
            <li
              key={interest}
              className={`rounded-full px-2.5 py-1 text-xs font-bold text-ink nb-border-sm ${getPastelFill(idx)}`}
            >
              {interest}
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}
