const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function isProductDemoDatabase(env = process.env): boolean {
  if (
    env.SKILLSWAP_PRODUCT_DEMO !== "true" ||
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
