import { auth } from "@/src/lib/auth";
import { eq } from "drizzle-orm";
import { db, pool } from "@/src/db/client";
import { authUsers } from "@/src/db/auth-schema";
import { demoAdmins } from "@/src/db/demo-exchange-schema";
import { demoProfiles } from "@/src/db/demo-schema";
import { isRehearsalDemoDatabase } from "@/src/services/demo/environment";
import { getDemoProfile, writeDemoProfile } from "@/src/services/demo/profiles";
import type { DemoProfileInput } from "@/src/contracts/demo-profile";

const accounts = [
  [
    "Arsen Demo",
    "arsen-demo",
    "Python",
    "Figma",
    "I can help turn small datasets into working Python scripts. I want to learn to lay out a mobile screen in Figma.",
  ],
  [
    "Aisha Demo",
    "aisha-demo",
    "Figma",
    "Python",
    "I design mobile interfaces in Figma and want to use Python to organize research notes.",
  ],
  ["Daniyar Demo", "daniyar-demo", "Excel", "English"],
  ["Aruzhan Demo", "aruzhan-demo", "Python", "Figma"],
  ["Mira Demo", "mira-demo", "Figma", "Python"],
  ["Demo reviewer", "reviewer-demo", "", ""],
] as const;

async function seed() {
  const password = process.env.SKILLSWAP_REHEARSAL_PASSWORD;
  if (!isRehearsalDemoDatabase() || !password || password.length < 12)
    throw new Error(
      "Use a dedicated demo database and set a local rehearsal password of at least 12 characters.",
    );
  for (const [name, handle, teach, learn, bio = ""] of accounts) {
    const email = `${handle}@example.test`;
    let [account] = await db
      .select({ id: authUsers.id })
      .from(authUsers)
      .where(eq(authUsers.email, email));
    if (!account) {
      const response = await auth.api.signUpEmail({
        body: { name, email, password },
      });
      account = { id: response.user.id };
    }
    if (!teach || !learn) {
      await db
        .insert(demoAdmins)
        .values({ accountId: account.id })
        .onConflictDoNothing();
      continue;
    }
    if (await getDemoProfile(account.id)) continue;
    const input: DemoProfileInput = {
      displayName: name,
      city: "almaty",
      university: "",
      bio,
      visible: true,
      languages: ["en", "kk", "ru"],
      teachSkills: [{ name: teach, level: "intermediate" }],
      learnSkills: [{ name: learn, level: "beginner" }],
      availability: [{ day: "mon", start: "17:00", end: "19:00" }],
    };
    const saved = await writeDemoProfile(account.id, input);
    await db
      .update(demoProfiles)
      .set({ synthetic: true })
      .where(eq(demoProfiles.id, saved.id));
  }
  console.log(
    "Prepared five synthetic participants and one separate demo reviewer.",
  );
}

seed()
  .catch((error: unknown) => {
    console.error(
      error instanceof Error
        ? error.message
        : "Could not prepare rehearsal accounts.",
    );
    process.exitCode = 1;
  })
  .finally(() => pool.end());
