import { demoProfileInput, demoWeekdays } from "@/src/contracts/demo-profile";
import { db, pool } from "@/src/db/client";
import { demoProfiles } from "@/src/db/demo-schema";
import { isProductDemoDatabase } from "@/src/services/demo/environment";

const fixtures = [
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
];

async function seed() {
  if (!isProductDemoDatabase())
    throw new Error("A local isolated SkillSwap demo database is required.");

  const profiles = fixtures.map((fixture, index) => {
    const { visible, ...details } = demoProfileInput.parse({
      displayName: fixture.name,
      city: fixture.city,
      languages: fixture.languages,
      university: "",
      bio: "",
      teachSkills: [{ name: fixture.teach, level: "intermediate" }],
      learnSkills: [{ name: fixture.learn, level: "beginner" }],
      availability: [
        {
          day: demoWeekdays[Math.floor(index / 2) % demoWeekdays.length],
          start: "17:00",
          end: "19:00",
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
