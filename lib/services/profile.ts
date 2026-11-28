/**
 * The ONLY shape of another user's profile that ever leaves the server.
 * Built field-by-field (never spread a row) so a new DB column can't leak by accident.
 */
export type PublicProfile = {
  id: string;
  name: string;
  age: number;
  photoUrl: string;
  bio: string;
  city: string;
  interests: string[];
};

export const PUBLIC_PROFILE_KEYS = [
  "id",
  "name",
  "age",
  "photoUrl",
  "bio",
  "city",
  "interests",
] as const;

type RawProfile = {
  id: string;
  name: string;
  age: number | string;
  photo_url: string;
  bio: string;
  city: string;
  interests: string[] | null;
};

export function toPublicProfile(r: RawProfile): PublicProfile {
  return {
    id: r.id,
    name: r.name,
    age: Number(r.age),
    photoUrl: r.photo_url,
    bio: r.bio,
    city: r.city,
    interests: r.interests ?? [],
  };
}

export function toIso(v: unknown): string {
  return (v instanceof Date ? v : new Date(String(v))).toISOString();
}
