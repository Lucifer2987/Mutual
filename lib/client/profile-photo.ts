import type { PublicProfile } from "./types";

const WOMEN_FIRST_NAMES = new Set([
  "ananya",
  "diya",
  "ishita",
  "saanvi",
  "myra",
  "kiara",
  "aadhya",
  "navya",
  "pari",
  "anika",
  "riya",
  "tara",
  "meera",
  "sara",
  "avni",
  "zara",
  "tanvi",
]);

const MEN_FIRST_NAMES = new Set([
  "aarav",
  "vihaan",
  "arjun",
  "kabir",
  "reyansh",
  "aditya",
  "rohan",
  "krishna",
  "ayaan",
  "ishaan",
  "dhruv",
  "atharv",
  "shaurya",
  "yash",
  "vivaan",
  "kunal",
  "neil",
]);

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Maps each profile deterministically to a realistic dating-app portrait
 * on the frontend without altering backend seed data.
 */
export function getProfilePhotoUrl(profile: Pick<PublicProfile, "id" | "name" | "photoUrl">): string {
  const firstName = profile.name.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  const hash = hashString(profile.id);
  const portraitIndex = (hash % 90) + 1; // 1..90

  if (WOMEN_FIRST_NAMES.has(firstName)) {
    return `https://randomuser.me/api/portraits/women/${portraitIndex}.jpg`;
  }
  if (MEN_FIRST_NAMES.has(firstName)) {
    return `https://randomuser.me/api/portraits/men/${portraitIndex}.jpg`;
  }

  // Fallback deterministic split for any unknown name
  const folder = hash % 2 === 0 ? "women" : "men";
  return `https://randomuser.me/api/portraits/${folder}/${portraitIndex}.jpg`;
}
