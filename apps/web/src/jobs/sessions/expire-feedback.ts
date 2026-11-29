import { Pool } from "pg";
import { expireUnansweredFeedback } from "../../domain/expire-feedback";

async function main() {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    console.error("Set DATABASE_URL to the target environment.");
    process.exitCode = 1;
    return;
  }

  const pool = new Pool({ connectionString });
  try {
    const count = await expireUnansweredFeedback(pool);
    console.info(`Marked ${count} overdue feedback record(s).`);
  } finally {
    await pool.end();
  }
}

main().catch(() => {
  console.error("Feedback expiry failed.");
  process.exitCode = 1;
});
