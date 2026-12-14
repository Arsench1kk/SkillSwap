type Environment = Readonly<Record<string, string | undefined>>;

const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function isRehearsalDemoDatabase(
  env: Environment = process.env,
): boolean {
  if (
    env.SKILLSWAP_PRODUCT_DEMO !== "true" ||
    env.SKILLSWAP_HOSTED_COURSE === "true" ||
    env.SKILLSWAP_DATA_ORIGIN !== "rehearsal" ||
    !env.DATABASE_URL
  )
    return false;

  try {
    const target = new URL(env.DATABASE_URL);
    return (
      (target.protocol === "postgres:" || target.protocol === "postgresql:") &&
      localHosts.has(target.hostname) &&
      /^\/skillswap_demo(?:_[a-z0-9_]+)?$/.test(target.pathname) &&
      target.port !== "" &&
      !target.search &&
      !target.hash
    );
  } catch {
    return false;
  }
}

/** A hosted course opts into real data and validated TLS without enabling rehearsal tools. */
export function hostedCourseDatabaseUrl(
  env: Environment = process.env,
): string | undefined {
  if (
    env.SKILLSWAP_HOSTED_COURSE !== "true" ||
    env.SKILLSWAP_PRODUCT_DEMO !== "true" ||
    env.NODE_ENV !== "production" ||
    env.SKILLSWAP_DATA_ORIGIN !== "real_pilot" ||
    env.AUTH_REQUIRE_EMAIL_VERIFICATION !== "true" ||
    env.AUTH_DEV_SKIP_EMAIL_VERIFICATION === "true" ||
    (env.BETTER_AUTH_SECRET?.trim().length ?? 0) < 32 ||
    !env.RESEND_API_KEY?.trim() ||
    !env.AUTH_EMAIL_FROM?.trim() ||
    !env.SKILLSWAP_DATABASE_CA_FILE?.startsWith("/")
  ) {
    return;
  }

  try {
    const auth = new URL(env.BETTER_AUTH_URL ?? "");
    const app = new URL(env.NEXT_PUBLIC_APP_URL ?? "");
    const target = new URL(env.DATABASE_URL ?? "");
    if (
      auth.protocol !== "https:" ||
      localHosts.has(auth.hostname) ||
      auth.href !== auth.origin + "/" ||
      app.href !== auth.href ||
      (target.protocol !== "postgres:" && target.protocol !== "postgresql:") ||
      !target.hostname ||
      localHosts.has(target.hostname) ||
      !target.username ||
      !target.password ||
      target.pathname.length < 2 ||
      target.search ||
      target.hash
    ) {
      return;
    }
    target.searchParams.set("sslmode", "verify-full");
    target.searchParams.set("sslrootcert", env.SKILLSWAP_DATABASE_CA_FILE);
    return target.toString();
  } catch {
    return;
  }
}

export function appDatabaseUrl(env: Environment = process.env): string {
  if (env.SKILLSWAP_HOSTED_COURSE === "true") {
    const hosted = hostedCourseDatabaseUrl(env);
    if (!hosted) throw new Error("Invalid hosted course configuration");
    return hosted;
  }
  return (
    env.DATABASE_URL ??
    "postgres://skillswap:skillswap@localhost:5433/skillswap"
  );
}

export function isProductDemoDatabase(env: Environment = process.env): boolean {
  return isRehearsalDemoDatabase(env) || Boolean(hostedCourseDatabaseUrl(env));
}
