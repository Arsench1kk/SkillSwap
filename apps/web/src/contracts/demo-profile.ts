import { z } from "zod";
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
const window = z
  .strictObject({
    day: z.enum(demoWeekdays),
    start: localTime,
    end: localTime,
  })
  .refine(({ start, end }) => start < end);

export const demoProfileInput = z.strictObject({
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
    .max(3)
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
});

export const demoCatalogInput = z.strictObject({
  profileId: z.uuid().optional(),
  q: z.string().trim().max(100).optional(),
  city: z.enum(demoCities).optional(),
  language: z.enum(demoLanguages).optional(),
  side: z.enum(["teach", "learn"]).optional(),
  saved: z.literal("1").optional(),
  mutual: z.literal("1").optional(),
  day: z.enum(demoWeekdays).optional(),
  category: z
    .enum(["design", "data", "programming", "languages", "other"])
    .optional(),
  sort: z.enum(["name", "reviews"]).optional(),
});

export type DemoProfileInput = z.infer<typeof demoProfileInput>;
export type DemoProfile = DemoProfileInput & { id: string; synthetic: boolean };
export type DemoPublicProfile = Omit<DemoProfile, "visible"> & {
  saved: boolean;
  canSave: boolean;
  bookable: boolean;
  verifiedSkills?: string[];
  reputation: { count: number; usefulness: number; trust: number } | null;
};
export type DemoCatalogInput = z.infer<typeof demoCatalogInput>;
