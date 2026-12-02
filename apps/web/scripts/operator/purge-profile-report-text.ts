import { db, pool } from "../../src/db/client";
import { purgeExpiredProfileReportText } from "../../src/services/operator/profile-reports";

async function main() {
  if (!process.env.DATABASE_URL) throw new Error();
  console.log(
    JSON.stringify({ cleared: await purgeExpiredProfileReportText(db) }),
  );
}

main()
  .catch(() => {
    console.error(
      "Could not clear expired profile report text. Check the database connection and permissions.",
    );
    process.exitCode = 1;
  })
  .finally(() => pool.end());
