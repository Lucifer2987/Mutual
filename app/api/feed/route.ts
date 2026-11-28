import { getDb } from "@/lib/db/client";
import { handler } from "@/lib/http";
import { getFeed, parseFeedQuery } from "@/lib/services/feed";

export const dynamic = "force-dynamic";

export const GET = handler("feed", async (req) => {
  const query = parseFeedQuery(new URL(req.url).searchParams);
  return getFeed(getDb(), query);
});
