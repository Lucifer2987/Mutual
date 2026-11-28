import { NextResponse } from "next/server";
import { ServiceError } from "./services/errors";

const NO_STORE = { "Cache-Control": "no-store" };

export function errorResponse(code: string, message: string, status: number) {
  return NextResponse.json({ error: { code, message } }, { status, headers: NO_STORE });
}

/**
 * Wraps a route handler: JSON + no-store on every response, a consistent error shape,
 * and a Server-Timing header (+ console line in dev) with total handler time.
 * Internal errors never echo DB messages to the client.
 */
export function handler<C>(name: string, fn: (req: Request, ctx: C) => Promise<unknown>) {
  return async (req: Request, ctx: C) => {
    const t0 = performance.now();
    let res: NextResponse;
    try {
      res = NextResponse.json(await fn(req, ctx), { headers: NO_STORE });
    } catch (e) {
      if (e instanceof ServiceError) {
        res = errorResponse(e.code, e.message, e.status);
      } else {
        console.error(`[${name}]`, e);
        res = errorResponse("internal", "Something went wrong", 500);
      }
    }
    const ms = performance.now() - t0;
    res.headers.set("Server-Timing", `app;desc="${name}";dur=${ms.toFixed(1)}`);
    if (process.env.NODE_ENV !== "production" || process.env.LOG_TIMING === "true") {
      console.log(`[timing] ${name} ${res.status} ${ms.toFixed(1)}ms`);
    }
    return res;
  };
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new ServiceError("bad_request", "Body must be valid JSON");
  }
}
