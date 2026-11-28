import { getDb } from "@/lib/db/client";
import { handler } from "@/lib/http";
import { getMatches } from "@/lib/services/matches";

export const dynamic = "force-dynamic";

export const GET = handler("matches", async () => ({ matches: await getMatches(getDb()) }));
