import { getDb } from "@/lib/db/client";
import { handler, readJson } from "@/lib/http";
import { parseSwipeBody, recordSwipe } from "@/lib/services/swipe";

export const dynamic = "force-dynamic";

export const POST = handler("swipe", async (req) => {
  const input = parseSwipeBody(await readJson(req));
  return recordSwipe(getDb(), input);
});
