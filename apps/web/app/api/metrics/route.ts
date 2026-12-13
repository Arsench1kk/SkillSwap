import { connection } from "next/server";
import { pool } from "@/src/db/client";
import {
  collectProductSamples,
  excludedAccounts,
  isAuthorizedScrape,
  metricsToken,
  renderPrometheus,
  runtimeSamples,
  type Sample,
} from "@/src/services/monitoring/metrics";

// Scrapers poll every minute; product numbers are cached briefly so a burst
// of scrapes costs at most one set of queries.
const cacheMs = 30_000;
let cached: { at: number; samples: Sample[]; queryMs: number } | undefined;

const headers = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex",
};

export async function GET(request: Request) {
  // The token is read at request time. Without this, a build without the
  // token would prerender the 404 and serve it even after the token is set.
  await connection();
  const token = metricsToken();
  // Without a configured token the endpoint does not exist.
  if (!token) return new Response(null, { status: 404, headers });
  if (!isAuthorizedScrape(request.headers.get("authorization"), token))
    return new Response(null, {
      status: 401,
      headers: { ...headers, "WWW-Authenticate": "Bearer" },
    });

  let databaseUp = 1;
  if (!cached || Date.now() - cached.at > cacheMs) {
    const started = performance.now();
    try {
      const samples = await collectProductSamples(pool, excludedAccounts());
      cached = {
        at: Date.now(),
        samples,
        queryMs: performance.now() - started,
      };
    } catch {
      console.error("[metrics] product query failed");
      databaseUp = 0;
    }
  }

  const body = renderPrometheus([
    ...runtimeSamples(),
    {
      name: "skillswap_database_up",
      help: "1 when the last product query succeeded.",
      type: "gauge",
      values: [{ value: databaseUp }],
    },
    {
      name: "skillswap_database_query_seconds",
      help: "Duration of the last successful set of product queries.",
      type: "gauge",
      values: [{ value: (cached?.queryMs ?? 0) / 1000 }],
    },
    ...(databaseUp && cached ? cached.samples : []),
  ]);
  return new Response(body, {
    headers: {
      ...headers,
      "Content-Type": "text/plain; version=0.0.4; charset=utf-8",
    },
  });
}
