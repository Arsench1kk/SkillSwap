const origin = new URL(process.argv[2] ?? "");

if (origin.protocol !== "https:" || origin.href !== origin.origin + "/") {
  throw new Error("Provide the application's HTTPS origin without a path.");
}

const checks = [
  {
    path: "/",
    verify: async (response) =>
      response.ok && (await response.text()).includes("SkillSwap"),
  },
  {
    path: "/api/demo/catalog?q=skillswap-release-health-check",
    verify: async (response) =>
      response.ok && Array.isArray((await response.json()).profiles),
  },
  {
    path: "/api/demo/messages",
    verify: (response) => response.status === 401,
  },
  {
    path: "/api/demo/analytics",
    verify: (response) => response.status === 404,
  },
  ...[
    "/demo?view=lab",
    "/demo?view=launch",
    "/demo?view=analytics",
    "/dev/kit",
  ].map((path) => ({
    path,
    verify: async (response) =>
      response.status === 404 ||
      (await response.text()).includes("NEXT_HTTP_ERROR_FALLBACK;404"),
  })),
];

for (const { path, verify } of checks) {
  const response = await fetch(new URL(path, origin), {
    redirect: "manual",
    signal: AbortSignal.timeout(15_000),
  });
  if (!(await verify(response))) {
    throw new Error(
      `Unexpected application response for ${path}: ${response.status}`,
    );
  }
  console.log(`OK ${path} (${response.status})`);
}
