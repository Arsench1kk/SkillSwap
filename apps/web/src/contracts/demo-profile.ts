import { z } from "zod";
import { medalIds, type MedalAward } from "./demo-achievements";
import { locales } from "../i18n/config";
import { mentorCities } from "./mentor-profile";

export const demoCities = mentorCities;
export const demoLanguages = locales;
export const demoLevels = ["beginner", "intermediate", "advanced"] as const;
export const demoWeekdays = [
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
  "sun",
] as const;

export const demoDisciplines = [
  "programming",
  "design",
  "data",
  "business",
  "marketing",
  "languages",
  "education",
  "other",
] as const;

export type DemoDiscipline = (typeof demoDisciplines)[number];

export function profileSkillKey(name: string) {
  return name.trim().normalize("NFKC").toLowerCase();
}

const portfolioItem = z.strictObject({
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().min(1).max(200).optional(),
  skill: z.string().trim().min(1).max(50).optional(),
  url: z
    .url({ protocol: /^https$/ })
    .max(240)
    .refine((input) => {
      try {
        const url = new URL(input);
        return !url.username && !url.password && !url.search && !url.hash;
      } catch {
        return false;
      }
    }),
});

const skill = z.strictObject({
  name: z.string().trim().min(1).max(50),
  level: z.enum(demoLevels),
});

const skills = z
  .array(skill)
  .min(1)
  .max(5)
  .refine((values) => {
    const names = values.map(({ name }) => name.toLowerCase());
    return new Set(names).size === names.length;
  });

const localTime = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
export const maxAvailabilityWindowsPerDay = 3;

const window = z
  .strictObject({
    day: z.enum(demoWeekdays),
    start: localTime,
    end: localTime,
  })
  .refine(({ start, end }) => start < end);

const profileImage = z
  .string()
  .max(210_000)
  .regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/);
export const demoProfileInput = z
  .strictObject({
    displayName: z.string().trim().min(1).max(80),
    city: z.enum(demoCities),
    university: z.string().trim().max(120),
    bio: z.string().trim().max(320),
    languages: z
      .array(z.enum(demoLanguages))
      .min(1)
      .max(3)
      .refine((languages) => new Set(languages).size === languages.length),
    teachSkills: skills,
    learnSkills: skills,
    availability: z
      .array(window)
      .min(1)
      .max(demoWeekdays.length * maxAvailabilityWindowsPerDay)
      .refine((values) =>
        demoWeekdays.every(
          (day) =>
            values.filter((window) => window.day === day).length <=
            maxAvailabilityWindowsPerDay,
        ),
      )
      .refine((values) =>
        values.every(({ day, start, end }, index) =>
          values
            .slice(0, index)
            .every(
              (other) =>
                other.day !== day || other.end <= start || end <= other.start,
            ),
        ),
      ),
    visible: z.boolean(),
    banner: z.enum(demoDisciplines).optional(),
    bannerTheme: z.enum(["pearl", "trust"]).optional(),
    avatarImage: profileImage.optional(),
    bannerImage: profileImage.optional(),
    showcase: z.array(z.enum(medalIds)).max(6).optional(),
    portfolioHidden: z.boolean().optional(),
    achievementsHidden: z.boolean().optional(),
    portfolio: z.array(portfolioItem).max(3).optional(),
  })
  .refine(
    ({ portfolio, teachSkills, learnSkills }) => {
      const skills = new Set(
        [...teachSkills, ...learnSkills].map(({ name }) =>
          profileSkillKey(name),
        ),
      );
      return !portfolio?.some(
        ({ skill }) => skill && !skills.has(profileSkillKey(skill)),
      );
    },
    { path: ["portfolio"] },
  );

export const demoCatalogInput = z.strictObject({
  profileId: z.uuid().optional(),
  q: z.string().trim().max(100).optional(),
  city: z.enum(demoCities).optional(),
  language: z.enum(demoLanguages).optional(),
  side: z.enum(["teach", "learn"]).optional(),
  saved: z.literal("1").optional(),
  mutual: z.literal("1").optional(),
  day: z.enum(demoWeekdays).optional(),
  category: z.enum(demoDisciplines).optional(),
  sort: z.enum(["name", "reviews"]).optional(),
});

export type DemoProfileInput = z.infer<typeof demoProfileInput>;
export type DemoProfile = DemoProfileInput & { id: string; synthetic: boolean };
export type DemoPublicProfile = Omit<DemoProfile, "visible"> & {
  saved: boolean;
  avatarUrl?: string;
  bannerUrl?: string;
  medals?: MedalAward[];
  canSave: boolean;
  bookable: boolean;
  verifiedSkills?: string[];
  compatibility?: { learn: string[]; teach: string[] };
  messageExchangeId?: string;
  completedExchanges?: number;
  achievements?: {
    completedSwap: boolean;
    taughtSession: boolean;
    firstLearningSession: boolean;
  };
  reputation: { count: number; usefulness: number; trust: number } | null;
};
export type DemoCatalogInput = z.infer<typeof demoCatalogInput>;
