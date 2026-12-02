import { db, pool } from "../../src/db/client";
import { moderateMentorProfile } from "../../src/services/profile/moderate-mentor-profile";
import {
  listOpenProfileReports,
  readProfileReport,
  recordProfileReportReply,
} from "../../src/services/operator/profile-reports";

const usage =
  "Usage: profile-reports.ts queue <operator ID> | open/replied <operator ID> <report UUID> | restrict/lift <operator ID> <profile UUID>";

async function main() {
  const [command, operatorId, id, extra] = process.argv.slice(2);
  if (!process.env.DATABASE_URL || !operatorId || extra) throw new Error(usage);
  if (!process.stdout.isTTY) throw new Error("Run from a private terminal.");
  if (command === "queue" && !id) {
    console.log(
      JSON.stringify(await listOpenProfileReports(db, operatorId), null, 2),
    );
    return;
  }
  if (!id) throw new Error(usage);
  switch (command) {
    case "open":
      console.log(
        JSON.stringify(await readProfileReport(db, operatorId, id), null, 2),
      );
      return;
    case "replied":
      console.log(
        JSON.stringify(await recordProfileReportReply(db, operatorId, id)),
      );
      return;
    case "restrict":
    case "lift":
      console.log(
        JSON.stringify(
          await moderateMentorProfile(db, {
            operatorId,
            publicId: id,
            action: command,
          }),
        ),
      );
      return;
    default:
      throw new Error(usage);
  }
}

main()
  .catch((error: unknown) => {
    const message =
      error instanceof Error &&
      [
        usage,
        "Run from a private terminal.",
        "Active operator required",
      ].includes(error.message)
        ? error.message
        : "Could not complete the profile report command. Check the IDs and database.";
    console.error(message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
