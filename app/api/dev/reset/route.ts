import { devEndpointsEnabled } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { handler } from "@/lib/http";
import { ServiceError } from "@/lib/services/errors";
import { resetMe } from "@/lib/seed";

export const dynamic = "force-dynamic";

export const POST = handler("dev/reset", async () => {
  // Same 404 as any unknown route when disabled: don't advertise it exists.
  if (!devEndpointsEnabled()) throw new ServiceError("not_found", "Not found");
  await resetMe(getDb());
  return { ok: true };
});
