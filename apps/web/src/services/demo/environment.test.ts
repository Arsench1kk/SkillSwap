import { describe, expect, it } from "vitest";
import {
  appDatabaseUrl,
  hostedCourseDatabaseUrl,
  isProductDemoDatabase,
  isRehearsalDemoDatabase,
} from "./environment";

const rehearsal = {
  SKILLSWAP_PRODUCT_DEMO: "true",
  SKILLSWAP_DATA_ORIGIN: "rehearsal",
  DATABASE_URL: "postgres://127.0.0.1:5433/skillswap_demo_test",
};

const hosted = {
  SKILLSWAP_PRODUCT_DEMO: "true",
  SKILLSWAP_HOSTED_COURSE: "true",
  SKILLSWAP_DATA_ORIGIN: "real_pilot",
  NODE_ENV: "production",
  AUTH_REQUIRE_EMAIL_VERIFICATION: "true",
  BETTER_AUTH_SECRET: "fixture".repeat(8),
  BETTER_AUTH_URL: "https://skillswap.example",
  NEXT_PUBLIC_APP_URL: "https://skillswap.example/",
  RESEND_API_KEY: "test-fixture",
  AUTH_EMAIL_FROM: "test@skillswap.example",
  DATABASE_URL: "postgres://fixture:fixture@postgres.example/course",
  SKILLSWAP_DATABASE_CA_FILE: "/path/provider-ca.pem",
};

describe("course deployment modes", () => {
  it("keeps the loopback-only rehearsal and hosted modes separate", () => {
    expect(isRehearsalDemoDatabase(rehearsal)).toBe(true);
    expect(isProductDemoDatabase(rehearsal)).toBe(true);
    expect(isRehearsalDemoDatabase(hosted)).toBe(false);
    expect(isProductDemoDatabase(hosted)).toBe(true);
    expect(
      isProductDemoDatabase({ ...rehearsal, SKILLSWAP_HOSTED_COURSE: "true" }),
    ).toBe(false);
    expect(
      isProductDemoDatabase({ ...hosted, SKILLSWAP_HOSTED_COURSE: "" }),
    ).toBe(false);
  });

  it("uses verified TLS for provider-managed URLs without changing the credentials", () => {
    const url = new URL(appDatabaseUrl(hosted));
    expect(url.hostname).toBe("postgres.example");
    expect(url.username).toBe("fixture");
    expect(url.pathname).toBe("/course");
    expect(url.searchParams.get("sslmode")).toBe("verify-full");
    expect(url.searchParams.get("sslrootcert")).toBe("/path/provider-ca.pem");
  });

  it.each([
    { NODE_ENV: "development" },
    { SKILLSWAP_DATA_ORIGIN: "rehearsal" },
    { AUTH_REQUIRE_EMAIL_VERIFICATION: "false" },
    { AUTH_DEV_SKIP_EMAIL_VERIFICATION: "true" },
    { BETTER_AUTH_URL: "http://skillswap.example" },
    { NEXT_PUBLIC_APP_URL: "https://other.example/" },
    { BETTER_AUTH_SECRET: "" },
    { RESEND_API_KEY: "" },
    { SKILLSWAP_DATABASE_CA_FILE: "" },
    { DATABASE_URL: "postgres://fixture:fixture@localhost/course" },
    {
      DATABASE_URL:
        "postgres://fixture:fixture@postgres.example/course?sslmode=no-verify",
    },
  ])("rejects incomplete or unsafe hosted configuration (%j)", (invalid) => {
    const env = { ...hosted, ...invalid };
    expect(hostedCourseDatabaseUrl(env)).toBeUndefined();
    expect(isProductDemoDatabase(env)).toBe(false);
    expect(() => appDatabaseUrl(env)).toThrow(
      "Invalid hosted course configuration",
    );
  });
});
