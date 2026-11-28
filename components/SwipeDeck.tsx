"use client";

import {
  animate,
  motion,
  type PanInfo,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "framer-motion";
import { Heart, X } from "lucide-react";
import { getImageProps } from "next/image";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PublicProfile, SwipeDirection } from "@/lib/client/types";
import { PROFILE_CARD_IMAGE_SIZES, ProfileCard } from "./ProfileCard";

interface SwipeDeckProps {
  cards: PublicProfile[];
  onSwipe: (profile: PublicProfile, direction: SwipeDirection) => void;
  isKeyboardEnabled: boolean;
}

const SWIPE_DISTANCE_THRESHOLD = 100;
const SWIPE_VELOCITY_THRESHOLD = 500;
const FLY_OUT_DISTANCE = 480;

export function SwipeDeck({
  cards,
  onSwipe,
  isKeyboardEnabled,
}: SwipeDeckProps) {
  const prefersReducedMotion = useReducedMotion();
  const topCard = cards[0];
  const nextCard = cards[1];

  const [forcedDirection, setForcedDirection] = useState<SwipeDirection | null>(null);
  const isAnimatingRef = useRef(false);

  const x = useMotionValue(0);
  const opacity = useMotionValue(1);
  const rotate = useTransform(x, [-240, 0, 240], [-16, 0, 16]);
  const dragLikeOpacity = useTransform(x, [20, 110], [0, 1]);
  const dragPassOpacity = useTransform(x, [-110, -20], [1, 0]);

  // Reset motion values whenever the top card changes. Layout effect = before paint;
  // with useEffect the new top card painted one frame at the fly-out x / opacity 0.
  useLayoutEffect(() => {
    x.set(0);
    opacity.set(1);
    setForcedDirection(null);
    isAnimatingRef.current = false;
  }, [topCard?.id, x, opacity]);

  // Preload images for the next 2 cards in the stack. Use the same optimized
  // /_next/image srcset as ProfileCard: preloading the raw remote URL fetched every
  // photo twice (original + optimized), which hurts most on slow connections.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const upcoming = cards.slice(1, 3);
    for (const profile of upcoming) {
      const { props } = getImageProps({
        src: profile.photoUrl,
        alt: "",
        fill: true,
        sizes: PROFILE_CARD_IMAGE_SIZES,
      });
      const img = new window.Image();
      if (props.sizes) img.sizes = props.sizes;
      if (props.srcSet) img.srcset = props.srcSet;
      img.src = props.src;
    }
  }, [cards]);

  const triggerSwipe = useCallback(
    async (direction: SwipeDirection) => {
      if (!topCard || isAnimatingRef.current) return;
      isAnimatingRef.current = true;
      setForcedDirection(direction);

      if (prefersReducedMotion) {
        await animate(opacity, 0, { duration: 0.16 });
      } else {
        const targetX = direction === "like" ? FLY_OUT_DISTANCE : -FLY_OUT_DISTANCE;
        await animate(x, targetX, {
          type: "spring",
          stiffness: 360,
          damping: 28,
        });
      }

      onSwipe(topCard, direction);
    },
    [topCard, prefersReducedMotion, opacity, x, onSwipe],
  );

  const handleDragEnd = useCallback(
    (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
      if (!topCard || isAnimatingRef.current) return;

      const swipedRight =
        info.offset.x > SWIPE_DISTANCE_THRESHOLD ||
        info.velocity.x > SWIPE_VELOCITY_THRESHOLD;
      const swipedLeft =
        info.offset.x < -SWIPE_DISTANCE_THRESHOLD ||
        info.velocity.x < -SWIPE_VELOCITY_THRESHOLD;

      if (swipedRight) {
        void triggerSwipe("like");
      } else if (swipedLeft) {
        void triggerSwipe("pass");
      } else {
        void animate(x, 0, {
          type: "spring",
          stiffness: 420,
          damping: 28,
        });
      }
    },
    [topCard, triggerSwipe, x],
  );

  useEffect(() => {
    if (!isKeyboardEnabled || !topCard) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        void triggerSwipe("pass");
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        void triggerSwipe("like");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isKeyboardEnabled, topCard, triggerSwipe]);

  if (!topCard) return null;

  const effectiveLikeOpacity = forcedDirection === "like" ? 1 : dragLikeOpacity;
  const effectivePassOpacity = forcedDirection === "pass" ? 1 : dragPassOpacity;

  return (
    <div className="flex h-full w-full flex-col items-center justify-between gap-4">
      {/* Stack of 2 cards */}
      <div className="relative w-full max-w-[380px] flex-1 min-h-0 max-h-[540px]">
        {nextCard ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 translate-y-3 scale-[0.95] transition-transform duration-200"
          >
            <ProfileCard profile={nextCard} />
          </div>
        ) : null}

        <motion.div
          key={topCard.id}
          style={{
            x: prefersReducedMotion ? 0 : x,
            rotate: prefersReducedMotion ? 0 : rotate,
            opacity,
          }}
          drag={prefersReducedMotion ? false : "x"}
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.85}
          onDragEnd={handleDragEnd}
          whileDrag={prefersReducedMotion ? undefined : { scale: 1.02 }}
          className="absolute inset-0 cursor-grab active:cursor-grabbing touch-pan-y"
        >
          <ProfileCard
            profile={topCard}
            likeOpacity={effectiveLikeOpacity}
            passOpacity={effectivePassOpacity}
            priority
          />
        </motion.div>
      </div>

      {/* Pass / Like action buttons */}
      <div className="flex shrink-0 items-center justify-center gap-6 pb-1">
        <button
          type="button"
          onClick={() => void triggerSwipe("pass")}
          aria-label={`Pass on ${topCard.name}`}
          className="nb-border nb-shadow nb-press nb-focus flex h-16 w-16 items-center justify-center rounded-full bg-surface text-ink hover:bg-pastel-lavender"
        >
          <X className="h-8 w-8 stroke-[3]" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => void triggerSwipe("like")}
          aria-label={`Like ${topCard.name}`}
          className="nb-border nb-shadow nb-press nb-focus flex h-16 w-16 items-center justify-center rounded-full bg-pink text-ink hover:bg-pink-hover"
        >
          <Heart className="h-8 w-8 fill-ink stroke-[2.5]" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
