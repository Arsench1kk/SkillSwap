import { spawnSync } from "node:child_process";
import { Pool } from "pg";

const operations = {
  feedback: "src/jobs/sessions/expire-feedback.ts",
  "report-text": "scripts/operator/purge-profile-report-text.ts",
};

async function main() {
  const operation = process.env.SKILLSWAP_MAINTENANCE_OPERATION;
  if (!operation || !Object.hasOwn(operations, operation)) {
    throw new Error("Unknown pilot maintenance operation.");
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString)
    throw new Error("Missing pilot maintenance database URL.");
  const database = new URL(connectionString);
  if (database.pathname !== "/skillswap_pilot") {
    throw new Error("Pilot maintenance requires the isolated pilot database.");
  }

  const pool = new Pool({ connectionString, connectionTimeoutMillis: 10_000 });
  try {
    const {
      rows: [target],
    } = await pool.query("select current_database() as name");
    if (target.name !== "skillswap_pilot") {
      throw new Error("Unexpected pilot maintenance database.");
    }
  } finally {
    await pool.end();
  }

  const result = spawnSync(
    process.execPath,
    ["--import", "tsx", operations[operation]],
    { stdio: "inherit", timeout: 90_000 },
  );
  if (result.status !== 0) throw new Error("Pilot maintenance command failed.");
}

main().catch(() => {
  console.error(
    "Pilot maintenance failed. Check the operation, isolated database URL and role.",
  );
  process.exitCode = 1;
});
