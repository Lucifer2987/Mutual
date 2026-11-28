export interface PublicProfile {
  id: string;
  name: string;
  age: number;
  photoUrl: string;
  bio: string;
  city: string;
  interests: string[];
}

export interface FeedResponse {
  profiles: PublicProfile[];
  hasMore: boolean;
}

export type SwipeDirection = "like" | "pass";

export interface SwipeRequest {
  targetId: string;
  direction: SwipeDirection;
}

export interface MatchItem {
  profile: PublicProfile;
  matchedAt: string;
}

export type SwipeResponse =
  | { matched: false }
  | { matched: true; match: MatchItem };

export interface MatchesResponse {
  matches: MatchItem[];
}

export interface ApiErrorResponse {
  error: {
    code: "bad_request" | "not_found" | "internal";
    message: string;
  };
}
