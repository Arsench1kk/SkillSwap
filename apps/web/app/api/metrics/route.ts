import { connection } from "next/server";
import { pool } from "@/src/db/client";
import {
  collectProductSamples,
  isAuthorizedScrape,
  metricsToken,
  renderPrometheus,
  runtimeSamples,
  type Sample,
} from "@/src/services/monitoring/metrics";

// Scrapers poll every minute; product numbers are cached briefly so a burst
// of scrapes costs at most one set of queries.
const cacheMs = 30_000;
type ProductCache = { at: number; samples: Sample[]; queryMs: number };
let cached: ProductCache | undefined;
let refreshing: Promise<ProductCache> | undefined;

async function productSamples(): Promise<ProductCache> {
  if (cached && Date.now() - cached.at <= cacheMs) return cached;
  if (!refreshing) {
    const started = performance.now();
    refreshing = collectProductSamples(pool)
      .then((samples) => {
        cached = {
          at: Date.now(),
          samples,
          queryMs: performance.now() - started,
        };
        return cached;
      })
      .catch((error: unknown) => {
        console.error("[metrics] product query failed");
        throw error;
      })
      .finally(() => {
        refreshing = undefined;
      });
  }
  return refreshing;
}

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

  const product = await productSamples().catch(() => undefined);

  const body = renderPrometheus([
    ...runtimeSamples(),
    {
      name: "skillswap_database_up",
      help: "1 when the last product query succeeded.",
      type: "gauge",
      values: [{ value: product ? 1 : 0 }],
    },
    {
      name: "skillswap_database_query_seconds",
      help: "Duration of the last successful set of product queries.",
      type: "gauge",
      values: [{ value: (cached?.queryMs ?? 0) / 1000 }],
    },
    ...(product?.samples ?? []),
  ]);
  return new Response(body, {
    headers: {
      ...headers,
      "Content-Type": "text/plain; version=0.0.4; charset=utf-8",
    },
  });
}
