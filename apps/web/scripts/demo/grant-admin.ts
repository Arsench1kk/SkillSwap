import { eq } from "drizzle-orm";
import { authUsers } from "@/src/db/auth-schema";
import { db, pool } from "@/src/db/client";
import { demoAdmins } from "@/src/db/demo-exchange-schema";
import { isRehearsalDemoDatabase } from "@/src/services/demo/environment";

async function grant() {
  const email = process.argv[2];
  if (!isRehearsalDemoDatabase() || !email?.endsWith("@example.test"))
    throw new Error(
      "Expected an explicitly enabled isolated demo and a synthetic account.",
    );
  const [account] = await db
    .select({ id: authUsers.id })
    .from(authUsers)
    .where(eq(authUsers.email, email))
    .limit(1);
  if (!account)
    throw new Error("The synthetic admin account must first sign up.");
  await db
    .insert(demoAdmins)
    .values({ accountId: account.id })
    .onConflictDoNothing();
  console.log("Demo admin role recorded.");
}

grant()
  .catch((error: unknown) => {
    console.error(
      error instanceof Error ? error.message : "Demo admin setup failed.",
    );
    process.exitCode = 1;
  })
  .finally(() => pool.end());
