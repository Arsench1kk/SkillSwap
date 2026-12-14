import { describe, expect, it } from "vitest";
import {
  excludedAccounts,
  isAuthorizedScrape,
  metricsToken,
  renderPrometheus,
  runtimeSamples,
} from "./metrics";

import { productCohort } from "./product-analytics";

const token = "t".repeat(40);

describe("metrics access", () => {
  it("stays off without a long enough token", () => {
    expect(metricsToken({})).toBeUndefined();
    expect(metricsToken({ SKILLSWAP_METRICS_TOKEN: "short" })).toBeUndefined();
    expect(metricsToken({ SKILLSWAP_METRICS_TOKEN: ` ${token} ` })).toBe(token);
  });

  it("accepts only the exact bearer token", () => {
    expect(isAuthorizedScrape(`Bearer ${token}`, token)).toBe(true);
    expect(isAuthorizedScrape(`bearer ${token}`, token)).toBe(true);
    expect(isAuthorizedScrape(`Bearer ${token}x`, token)).toBe(false);
    expect(isAuthorizedScrape(`Basic ${token}`, token)).toBe(false);
    expect(isAuthorizedScrape(null, token)).toBe(false);
  });

  it("withholds the cohort if either provenance setting is invalid", () => {
    const configured = {
      SKILLSWAP_METRICS_REAL_ACCOUNT_IDS: "student, student",
      SKILLSWAP_METRICS_REAL_SINCE: "2026-12-12T00:00:00Z",
    };
    expect(productCohort(configured).confirmed).toEqual(["student"]);
    expect(
      productCohort({
        ...configured,
        SKILLSWAP_METRICS_EXCLUDED_ACCOUNT_IDS: "qa, invalid id",
      }).confirmed,
    ).toEqual([]);
    expect(
      productCohort({
        ...configured,
        SKILLSWAP_METRICS_REAL_SINCE: "2026-12-12",
      }).confirmed,
    ).toEqual([]);
    expect(
      productCohort({
        ...configured,
        SKILLSWAP_METRICS_REAL_ACCOUNT_IDS: "student, invalid id",
      }).confirmed,
    ).toEqual([]);
  });

  it("keeps only well-formed excluded account ids", () => {
    expect(
      excludedAccounts({
        SKILLSWAP_METRICS_EXCLUDED_ACCOUNT_IDS: "a1, b_2 ,,bad id,'x'",
      }),
    ).toEqual(["a1", "b_2"]);
  });
});

describe("Prometheus rendering", () => {
  it("writes help, type, labels and escaped values", () => {
    expect(
      renderPrometheus([
        {
          name: "skillswap_test",
          help: "A test.",
          type: "gauge",
          values: [
            { labels: { window: 'a"b\\c' }, value: 3 },
            { value: Number.NaN },
          ],
        },
      ]),
    ).toBe(
      [
        "# HELP skillswap_test A test.",
        "# TYPE skillswap_test gauge",
        'skillswap_test{window="a\\"b\\\\c"} 3',
        "skillswap_test NaN",
        "",
      ].join("\n"),
    );
  });

  it("labels the build without leaking other environment values", () => {
    const text = renderPrometheus(
      runtimeSamples(
        {
          HEROKU_RELEASE_VERSION: "v27",
          HEROKU_SLUG_COMMIT: "71fec4ed545ea94b857318093208797f070bfe61",
          BETTER_AUTH_SECRET: "never-exported",
        },
        { rss: 1, heapUsed: 2 } as NodeJS.MemoryUsage,
        5,
      ),
    );
    expect(text).toContain(
      'skillswap_build_info{release="v27",commit="71fec4ed545e"} 1',
    );
    expect(text).not.toContain("never-exported");
  });
});
