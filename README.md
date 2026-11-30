# Mutual

Backend for a swipe-based **Discover** feature for a double-blind crush-matching app.
You swipe on profiles; a match is revealed **only** when both sides liked each other.
Nobody ever learns who liked them unless it's mutual.

Next.js (App Router) route handlers · TypeScript · Postgres (Neon) · Drizzle ORM · zod · vitest.
The UI is a placeholder (`app/page.tsx`) for now.

## Setup

```bash
npm install
cp .env.example .env        # fill in DATABASE_URL (+ TEST_DATABASE_URL for tests)
npm run seed                # runs migrations, then seeds (idempotent, safe to re-run)
npm run dev                 # http://localhost:3000
npm test                    # vitest against TEST_DATABASE_URL (truncates it!)
npm run build
```

Any Postgres works locally (e.g. `postgresql://postgres:postgres@localhost:5432/mutual_dev`).
Neon URLs (`*.neon.tech`) automatically use the Neon HTTP driver; other hosts use `node-postgres`.

### Environment variables

| Var | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | Postgres connection string (Neon pooled URL in prod) |
| `TEST_DATABASE_URL` | for tests | Separate DB or Neon branch. **Tests truncate all tables.** Must differ from `DATABASE_URL`. |
| `ENABLE_DEV_ENDPOINTS` | no | `true` enables `POST /api/dev/reset`. Leave unset in production. |
| `LOG_TIMING` | no | `true` logs per-request timing in production (always on in dev). |

### Project layout

```
lib/config.ts            CURRENT_USER_ID = "me" (single place), limits
lib/db/schema.ts         Drizzle schema (profiles, swipes, matches)
lib/db/client.ts         cached db client (Neon HTTP / node-postgres)
lib/services/*.ts        feed, swipe, matches logic. Pure functions taking a db, unit-testable
lib/seed/                seed data + seed()/resetMe()
lib/http.ts              JSON/no-store/error-shape/Server-Timing wrapper for handlers
app/api/*/route.ts       thin route handlers (parse → service → JSON)
drizzle/                 generated SQL migrations
scripts/seed.ts          npm run seed
tests/                   vitest suites (run against a real Postgres)
```

## Data model

```sql
profiles (id text PK, name, age int CHECK (age >= 18), photo_url, bio, city, interests text[])

swipes   (swiper_id → profiles, target_id → profiles, direction enum('like','pass'), created_at,
          PRIMARY KEY (swiper_id, target_id),             -- one swipe per pair, ever
          INDEX (target_id, swiper_id, direction),        -- "did target like me?" index-only lookup
          CHECK (swiper_id <> target_id))

matches  (user_a, user_b, created_at,
          PRIMARY KEY (user_a, user_b),
          CHECK (user_a < user_b))                        -- stored as (least, greatest)
```

The logged-in user is the profile row `id = 'me'`.

## API reference

All responses are JSON with `Cache-Control: no-store` and a `Server-Timing` header.
Errors always look like `{ "error": { "code": "bad_request" | "not_found" | "internal", "message": "..." } }`.

### `GET /api/feed?limit=10[&exclude=id1,id2]`

Profiles "me" hasn't swiped on, in random order. `limit` defaults to 10, max 20.
`exclude` (optional, ≤50 ids) skips cards the client already holds so you can prefetch without duplicates.

```bash
curl "localhost:3000/api/feed?limit=2"
```
```json
{
  "profiles": [
    { "id": "u_aac1e6e897", "name": "Ishita Gupta", "age": 21,
      "photoUrl": "https://picsum.photos/seed/u_aac1e6e897/600/800",
      "bio": "Lit major. I'll judge you by your bookshelf (lovingly).",
      "city": "Delhi", "interests": ["books", "poetry", "theatre", "momos"] },
    { "id": "u_c4c4536e48", "name": "Myra Kapoor", "age": 19,
      "photoUrl": "https://picsum.photos/seed/u_c4c4536e48/600/800",
      "bio": "Debate society. I will win the argument about pineapple pizza.",
      "city": "Delhi University", "interests": ["debate", "fashion", "travel"] }
  ],
  "hasMore": true
}
```
`?limit=50` → `400 {"error":{"code":"bad_request","message":"Invalid query: limit must be an integer 1-20; exclude at most 50 ids"}}`

### `POST /api/swipe`

Body: `{ "targetId": string, "direction": "like" | "pass" }`

```bash
curl -X POST localhost:3000/api/swipe -H 'content-type: application/json' \
  -d '{"targetId":"u_c01f60ef5a","direction":"like"}'
```
Mutual like:
```json
{ "matched": true,
  "match": { "profile": { "id": "u_c01f60ef5a", "name": "Dhruv Kulkarni", "age": 23,
               "photoUrl": "https://picsum.photos/seed/u_c01f60ef5a/600/800",
               "bio": "Mechanical engineer who fixes bikes for fun.", "city": "COEP Pune",
               "interests": ["bikes", "trekking", "misal pav", "f1"] },
             "matchedAt": "2026-11-28T06:48:50.479Z" } }
```
Pass, one-way like, or like on someone who passed on you, all byte-for-byte:
```json
{ "matched": false }
```
Repeating a swipe (in either direction) returns the **original** outcome and changes nothing.

| Case | Status | Body |
|---|---|---|
| `targetId` = me | 400 | `{"error":{"code":"bad_request","message":"You cannot swipe on yourself"}}` |
| unknown profile | 404 | `{"error":{"code":"not_found","message":"Profile not found"}}` |
| bad direction / body / JSON | 400 | `{"error":{"code":"bad_request",...}}` |

### `GET /api/matches`

Mutual matches only, newest first.
```json
{ "matches": [ { "profile": { "id": "u_c01f60ef5a", "name": "Dhruv Kulkarni", ... },
                 "matchedAt": "2026-11-28T06:48:50.479Z" } ] }
```

### `POST /api/dev/reset` (only if `ENABLE_DEV_ENDPOINTS=true`)

Deletes all of me's swipes and matches, then re-runs the seed. Returns `{ "ok": true }`.
When disabled it returns the same `404 not_found` as any unknown resource.

## Privacy decisions

The #1 constraint: **never reveal who liked you unless it's mutual.**

1. **Feed can't depend on inbound swipes.** The feed query reads only *my* swipes
   (`swiper_id = me`) for the anti-join; it never touches rows where `target_id = me`.
   Ordering is `ORDER BY random()`, never by score, recency or anything that could correlate with likes.
   A test checks that liked-me profiles' average position is mid-deck.
2. **Feed payload is a fixed allowlist.** `toPublicProfile()` builds the object field by field
   (`id, name, age, photoUrl, bio, city, interests`). DB rows are never spread, so a new column
   can't leak. Tests assert the exact key set.
3. **Non-match swipe responses are identical.** Pass, one-way like, and like on someone who passed on me
   all return exactly `{"matched":false}` with the same headers. Tests compare the raw response text.
4. **No timing branch on the other side's swipe.** `/swipe` is one SQL statement that always does the
   same work (target lookup, swipe insert, reciprocal index lookup, conditional match insert) for every
   direction. There's no "if they liked me, do extra work" path in application code.
5. **Errors don't leak.** The only errors are input validation (400) and "profile doesn't exist" (404),
   and neither depends on anyone's swipes. Internal errors return a generic message, and the DB error is only logged.
6. **No counts or badges.** No endpoint returns "N people like you", likes received, or similar.
7. **Swipes are final.** `PRIMARY KEY (swiper_id, target_id)` + `ON CONFLICT DO NOTHING`, so the first swipe wins
   forever. A repeat can't flip pass to like, which also stops anyone from probing "pass, then like to see if it matches".
   There is no undo endpoint.
8. **Match logic is server-only.** The client sends only `{targetId, direction}`. Match creation happens inside the SQL
   statement, and the client can't assert a match.
9. **Swiped profiles never come back**, enforced in SQL (`NOT EXISTS` against swipes), not in app code.
10. **Seed data has no tells.** Ids are opaque hashes (`u_` + 10 hex). Liked-me/passed-me profiles are chosen by an
    independent hash, and rows are inserted sorted by opaque id. Some profiles *passed* on me too, so "has an inbound
    swipe" ≠ "liked me". There's no `created_at` on profiles that could hint at insertion order.
11. **No caching.** All responses are `Cache-Control: no-store`, so nothing personal is cached by CDNs or browsers.

## Performance notes

- **`/feed` = one query**: anti-join `NOT EXISTS (swipes WHERE swiper_id = me AND target_id = p.id)` served by the
  swipes PK `(swiper_id, target_id)`:
  ```
  Limit → Sort (random()) → Merge Anti Join
           ├ Index Only Scan using profiles_pkey on profiles
           └ Bitmap Index Scan on swipes_swiper_id_target_id_pk (swiper_id = 'me')
  ```
  `ORDER BY random()` is a full sort of the candidate set, fine for thousands of profiles. At large scale you'd swap it
  for a random-offset/`TABLESAMPLE` approach, still independent of inbound likes.
- **`/swipe` = one round trip, one statement**: a data-modifying CTE (`target` → `INSERT swipe ON CONFLICT DO NOTHING`
  → `effective` direction → `reciprocal` → `INSERT match ON CONFLICT DO NOTHING` → result). One statement is atomic
  without an interactive transaction, which matters on Neon's HTTP driver. The reciprocal check is an index-only scan on
  `swipes_target_swiper_direction_idx`.
  - *Race handling:* if an identical request committed the same swipe/match while ours waited on the row lock, Postgres'
    statement snapshot can't see it. The service detects that (no effective direction, or a reciprocal like without a
    visible match) and re-runs the statement, which is then effectively a read. A test reproduces this deterministically
    by holding an uncommitted swipe+match in another transaction.
- **`/matches` = one query** joining matches → profiles, using the PK (user_a) and `matches_user_b_idx`.
- **Client reuse**: one Drizzle client per server instance, cached on `globalThis` (survives dev HMR). On Neon, the HTTP
  driver means no TCP/TLS connection setup or pool to exhaust per invocation.
- **Region**: `vercel.json` pins functions to **`sin1` (Singapore)** to sit next to a Neon project in
  **`aws-ap-southeast-1`**. If you create Neon elsewhere, change `regions` to match (e.g. `iad1` ↔ `aws-us-east-1`,
  `fra1` ↔ `aws-eu-central-1`, `bom1` ↔ `aws-ap-south-1`).
- **Timing**: every response has `Server-Timing: app;desc="<route>";dur=<ms>`, and dev logs `[timing] feed 200 1.1ms`.

Measured on a local `next start` build against local Postgres 18 (20 warm requests each, `Server-Timing` handler time):

| Endpoint | p50 | p95 |
|---|---|---|
| `GET /api/feed?limit=10` | 1.1 ms | 1.6 ms |
| `POST /api/swipe` | 2.8 ms | 3.4 ms |
| `GET /api/matches` | 0.9 ms | 1.3 ms |

Same build against the real Neon database (`aws-ap-southeast-1`, HTTP driver), called from a laptop outside the region:

| Endpoint | p50 | p95 |
|---|---|---|
| `GET /api/feed?limit=10` | 71 ms | 90 ms |
| `POST /api/swipe` | 79 ms | 87 ms |
| `GET /api/matches` | 72 ms | 82 ms |

Every endpoint costs about one round trip to Neon, and swipe costs no more than feed because it's a single statement.
This round trip is why the region is pinned. On Vercel `sin1`, next to the database, the round trip should be a few ms.

## Tests

`npm test` runs against `TEST_DATABASE_URL` (a real Postgres, so the SQL, constraints and races are real), re-seeding
before each test. It covers:

- mutual like creates exactly one match (and the response shape)
- one-way like → no match, response byte-identical to a pass
- like on a profile that passed on me → no match, identical response
- repeat swipe is idempotent and cannot flip direction (both pass→like and like→pass)
- 8 concurrent identical swipes (`Promise.all`) → one swipe row, one match, identical results
- forced race (blocked on an uncommitted swipe+match in another transaction) → all callers get the same match
- concurrent conflicting directions → first write wins, all callers agree
- swiped profiles never return in `/feed`, `me` never appears, `exclude=` works, limits enforced
- feed payload key set is exactly `id, name, age, photoUrl, bio, city, interests`
- liked-me profiles aren't front-loaded in feed order
- `/matches` returns only mutual matches, newest first
- validation and error shape; seed data invariants

## Frontend

Mobile-first PWA built with Next.js App Router, Tailwind CSS v4, Framer Motion, and `lucide-react` in a playful neo-brutalist visual style.

### Component structure

- `app/page.tsx` — `100dvh` app shell with two tabs (`Home` blank screen, `Discover` active experience) and `TabBar`.
- `components/DiscoverView.tsx` — Coordinates the Discover header (match count badge + optional dev-only `Reset demo` button), `SwipeDeck`, `MatchesView`, `MatchOverlay`, `ProfileSheet`, and `Toast`.
- `components/SwipeDeck.tsx` — Stack of 2 cards with Framer Motion horizontal drag (`±100px` distance or `±500px/s` velocity threshold), proportional rotation, `ArrowLeft`/`ArrowRight` keyboard shortcuts, Pass/Like action buttons, image preloading for the next 2 cards, and `prefers-reduced-motion` fade fallback.
- `components/ProfileCard.tsx` — 3:4 photo (`next/image` with blur placeholder), dark legibility gradient behind overlay text, chunky display name/age, city sticker badge, bio, pastel interest chips, and tilted `LIKE` / `PASS` stamps.
- `components/MatchOverlay.tsx` — Accessible `role="dialog"` with focus trap and `Escape` dismissal, dark navy backdrop, `"It's a match!"` display headline, tilted user/match photo frames, and `"Keep swiping"` / `"View matches"` actions.
- `components/MatchesView.tsx` & `components/ProfileSheet.tsx` — 2-column pastel-card grid of mutual matches (`matchedAt` formatted as relative time) and a bottom sheet for full profile details.
- `components/TabBar.tsx`, `components/Toast.tsx`, `components/ServiceWorkerRegister.tsx` — Bottom navigation bar with safe-area padding, non-blocking retry toast, and SW registration.

### State flow & privacy

- **Feed (`hooks/useFeed.ts`)**: Fetches `GET /api/feed?limit=10` on mount and prefetches the next batch when `<= 3` cards remain, passing `exclude=<deck IDs + most recent swiped IDs>` (capped at 50; older swipes are already persisted and excluded by the server). Client-side `dedupeProfiles()` guarantees a swiped profile never reappears.
- **Optimistic Swipe Queue (`lib/client/swipe-queue.ts`, `hooks/useSwipeQueue.ts`)**: Swipes remove the top card immediately and enqueue `{ targetId, direction }` into a sequential in-memory FIFO queue. Failed requests retry 3 times with exponential backoff; persistent failures show `"Couldn't save that swipe. Retrying…"` while continuing background retries without restoring the card.
- **Keepalive flush of pending swipes**: The queue lives in memory, so it's flushed whenever the page may be going away:
  - Every swipe `POST` uses `fetch(..., { keepalive: true })`, so a request already in flight completes even if the tab closes or reloads mid-request.
  - On `pagehide`, on `visibilitychange` to `hidden` (the last reliable event on mobile), and on unmount (switching to the Home tab), every swipe still waiting in the queue or in retry backoff is sent with `keepalive: true`. Each item is flushed at most once, and the in-flight item is skipped because its request is already keepalive.
  - **Why re-sending is safe:** if the page stays alive, the normal queue sends those swipes again. `POST /api/swipe` is idempotent: the first stored swipe wins, and a repeat returns the original outcome without changing state, so it can't flip like to pass or create a second match. Flushed requests are fire-and-forget. `onMatch` is driven only by the queue's own response, so a match overlay is never shown twice.
  - **Reset demo** calls `clear()` instead of flushing. It drops pending swipes and queued overlays, and waits for the in-flight swipe before `POST /api/dev/reset`, so no pre-reset swipe lands after the wipe.
- **Double-blind privacy**: No UI, state, prop, or log tracks inbound likes or counts. All non-match responses (`matched: false`) follow the exact same code path; only `matched: true` enqueues a `MatchOverlay` and refreshes `/api/matches`.

### Design tokens

All visual tokens live in `app/globals.css` (`:root` + `@theme inline`) and `lib/client/tokens.ts`:
- Surfaces & ink: `--color-bg` (`#FAF7F2`), `--color-surface` (`#FFFFFF`), `--color-ink` (`#111111`), `--color-navy` (`#11131C`).
- Accents & pastels: `--color-pink` (`#FF4D8D`), `--color-yellow` (`#FFE548`), `--color-pastel-lavender` (`#E5DEFF`), `--color-pastel-peach` (`#FDE2C8`), `--color-pastel-pink` (`#FCDCE8`), `--color-pastel-mint` (`#D1F2DF`).
- Geometry & type: `3px` solid `#111111` borders, `4px 4px 0 #111111` hard offset shadows with physical press translation, `Bricolage Grotesque` display font + `Plus Jakarta Sans` body font.

### PWA & Service Worker (`public/sw.js`, `app/manifest.ts`)

- **Manifest**: `Mutual` standalone PWA with `192x192`, `512x512`, and maskable `512x512` neo-brutalist icons generated from `public/icons/icon.svg`, plus `apple-touch-icon.png` and iOS standalone meta tags.
- **Versioned, per-build cache**: The worker is registered as `/sw.js?v=<build id>`. The build id is `NEXT_PUBLIC_SW_VERSION`, set in `next.config.ts` from `VERCEL_GIT_COMMIT_SHA`, or a timestamp locally. Each deploy changes the script URL, so the browser installs a new worker with its own cache, `mutual-shell-<build id>`. On `activate`, every older `mutual-shell-*` cache is deleted, so old build assets and stale shells don't accumulate.
- **What `sw.js` caches**:
  - **HTML:** only `/`, stored under one key regardless of query string. Navigations are network-first, so the cached `/` is used only as an offline fallback; other pages fall back to `/offline.html`.
  - **Static files (cache-first):** hashed Next.js build and font assets (`/_next/static/*`), local icons (`/icons/*`, `/apple-touch-icon.png`) and `/offline.html`.
- **What `sw.js` NEVER caches**: `/api/*` is never intercepted at all, including direct navigations to it and all non-GET requests such as `POST /api/swipe`. That keeps it strictly network-only, respecting `Cache-Control: no-store` and double-blind privacy. Remote profile photos (`picsum.photos`) and `/_next/image` responses are also never cached by the worker.

### Synced match (UI prototype)

When `NEXT_PUBLIC_ENABLE_DEV=true`, a **simulated UI-only demo** lets you preview what a simultaneous match celebration looks like without touching the backend, database, matches count, feed, or swipe queue:

- Swiping **LIKE** on a card starts a local 10-second countdown (`lib/client/synced-demo.ts`) and displays a `"Demo: they swiped right too"` pill with a countdown ring near the header (`components/SyncedDemoButton.tsx`). It disappears after 10 seconds or on the next swipe, and reads **only** the user's own local swipe.
- Tapping it opens `components/SyncedMatchOverlay.tsx` (`"⚡ SYNCED"`, `"DEMO"` corner sticker, `"You both swiped right at the same moment"`, tilted frames, lightning/spark animation respecting `prefers-reduced-motion`, optional `navigator.vibrate(200)`, and a single `"Keep swiping"` button).

**Production design:** In production, the server would set a `synced` flag on the match row when both likes land within $N$ seconds of each other, and push only existing mutual matches to the client via `/api/matches/live` polling (or a real-time channel such as Pusher or Ably)—never unreciprocated likes.

### Known limitations

- **Swipes pending while offline at tab close are lost.** If the device has no network when the tab is closed or reloaded, the keepalive flush can't reach the server. Those swipes are dropped, and the profiles reappear in Discover on the next visit. Covering this would need persisting the queue locally, e.g. in IndexedDB, which isn't implemented.
- **With JavaScript disabled, only the shell renders.** The prerendered HTML shows the header, tab bar and loading skeleton, but nothing loads or responds without JS, and there is no `<noscript>` message.

## Deploy to Vercel

1. Push this repo to GitHub and **Import** it in Vercel (framework auto-detected as Next.js).
2. In the Vercel project: **Storage → Marketplace → Neon → Create**, choose region **AWS ap-southeast-1 (Singapore)**
   to match `vercel.json` (or change `regions` to match your Neon region). Connect it to the project; this injects
   `DATABASE_URL` for all environments.
3. Optional env vars: `ENABLE_DEV_ENDPOINTS=true` on Preview only, if you want `/api/dev/reset` there.
4. Run migrations + seed once against the Neon DB from your machine:
   ```bash
   vercel env pull .env        # or copy DATABASE_URL from the Neon dashboard
   npm run seed
   ```
5. Deploy (`git push` or `vercel --prod`). Check: `curl https://<app>.vercel.app/api/feed`.

For tests against Neon, create a branch (e.g. `test`) in the Neon console and set `TEST_DATABASE_URL` to its URL.
