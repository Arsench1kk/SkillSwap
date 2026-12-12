import {
  demoProfileInput,
  demoWeekdays,
  type DemoProfileInput,
} from "@/src/contracts/demo-profile";
import { db, pool } from "@/src/db/client";
import { demoProfiles } from "@/src/db/demo-schema";
import { isRehearsalDemoDatabase } from "@/src/services/demo/environment";

const fixtures: {
  name: string;
  teach: string;
  learn: string;
  city: DemoProfileInput["city"];
  languages: DemoProfileInput["languages"];
  bio?: string;
  level?: DemoProfileInput["teachSkills"][number]["level"];
}[] = [
  {
    name: "Aisha Demo",
    teach: "Figma",
    learn: "Python",
    city: "almaty",
    languages: ["en", "kk"],
  },
  {
    name: "Arsen Demo",
    teach: "Python",
    learn: "Figma",
    city: "almaty",
    languages: ["ru", "en"],
  },
  {
    name: "Daniyar Demo",
    teach: "SQL",
    learn: "English",
    city: "astana",
    languages: ["kk", "ru"],
  },
  {
    name: "Mira Demo",
    teach: "Excel",
    learn: "SQL",
    city: "astana",
    languages: ["en", "ru"],
  },
  {
    name: "Alina Demo",
    teach: "Presentation design",
    learn: "Statistics",
    city: "almaty",
    languages: ["en", "ru"],
  },
  {
    name: "Timur Demo",
    teach: "Statistics",
    learn: "Presentation design",
    city: "almaty",
    languages: ["ru", "kk"],
  },
  {
    name: "Kamila Demo",
    teach: "English",
    learn: "Excel",
    city: "astana",
    languages: ["en", "kk"],
  },
  {
    name: "Ilyas Demo",
    teach: "HTML",
    learn: "Figma",
    city: "astana",
    languages: ["en"],
  },
  {
    name: "Dana Demo",
    teach: "Video editing",
    learn: "HTML",
    city: "almaty",
    languages: ["ru", "kk"],
  },
  {
    name: "Nura Demo",
    teach: "Illustration",
    learn: "Excel",
    city: "astana",
    languages: ["en", "kk"],
  },
  {
    name: "Ermek Demo",
    teach: "Linear algebra",
    learn: "Python",
    city: "almaty",
    languages: ["kk"],
  },
  {
    name: "Madina Demo",
    teach: "Data visualization",
    learn: "Illustration",
    city: "astana",
    languages: ["ru"],
  },
  {
    name: "Amina Demo",
    teach: "SwiftUI",
    learn: "Interface accessibility",
    city: "almaty",
    languages: ["kk", "en"],
    level: "advanced",
    bio: "Builds small SwiftUI apps for campus clubs. Wants to make form flows accessible with VoiceOver.",
  },
  {
    name: "Karina Demo",
    teach: "Interface accessibility",
    learn: "SwiftUI",
    city: "astana",
    languages: ["ru", "en"],
    level: "intermediate",
    bio: "Tests real mobile interfaces with a keyboard and screen reader. Wants to apply those checks in SwiftUI.",
  },
  {
    name: "Maksat Demo",
    teach: "Applied statistics",
    learn: "Data storytelling",
    city: "almaty",
    languages: ["kk", "ru"],
    level: "advanced",
    bio: "Works with student survey data and wants to present uncertainty clearly in a short research talk.",
  },
  {
    name: "Leila Demo",
    teach: "Data storytelling",
    learn: "Applied statistics",
    city: "astana",
    languages: ["en", "kk"],
    level: "intermediate",
    bio: "Builds charts for student publications. Wants to explain sampling and common survey errors.",
  },
  {
    name: "Askar Demo",
    teach: "Kotlin",
    learn: "Academic writing",
    city: "astana",
    languages: ["kk", "ru", "en"],
    level: "intermediate",
    bio: "Maintains an Android study planner and wants feedback on a one-page project proposal.",
  },
  {
    name: "Aigerim Demo",
    teach: "Academic writing",
    learn: "Kotlin",
    city: "almaty",
    languages: ["ru", "en"],
    level: "advanced",
    bio: "Helps classmates structure research papers. Wants to build a first Kotlin app that stores study notes.",
  },
];

async function seed() {
  if (!isRehearsalDemoDatabase())
    throw new Error("A local isolated SkillSwap demo database is required.");

  const profiles = fixtures.map((fixture, index) => {
    const { visible, ...details } = demoProfileInput.parse({
      displayName: fixture.name,
      city: fixture.city,
      languages: fixture.languages,
      university: "",
      bio: fixture.bio ?? "",
      teachSkills: [
        { name: fixture.teach, level: fixture.level ?? "intermediate" },
      ],
      learnSkills: [{ name: fixture.learn, level: "beginner" }],
      availability: [
        {
          day: demoWeekdays[Math.floor(index / 2) % demoWeekdays.length],
          start: index < 12 || index % 2 === 0 ? "17:00" : "18:00",
          end: index < 12 || index % 2 === 0 ? "19:00" : "20:00",
        },
      ],
      visible: true,
    });
    return {
      id: `d0000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
      details,
      visible,
      synthetic: true,
    };
  });
  const inserted = await db
    .insert(demoProfiles)
    .values(profiles)
    .onConflictDoNothing()
    .returning({ id: demoProfiles.id });
  console.log(`Added ${inserted.length} synthetic profiles.`);
}

seed()
  .catch(() => {
    console.error(
      "Could not seed synthetic demo profiles. Check the isolated target and migration.",
    );
    process.exitCode = 1;
  })
  .finally(() => pool.end());
