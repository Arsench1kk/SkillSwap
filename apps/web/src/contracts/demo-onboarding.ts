import { z } from "zod";
import {
  demoAvailabilityWindows,
  demoProfileInput,
  profileSkillKey,
} from "./demo-profile";

const fields = demoProfileInput.shape;
const teachOrLearn = z
  .array(fields.teachSkills.element)
  .max(5)
  .refine(
    (rows) =>
      new Set(rows.map(({ name }) => profileSkillKey(name))).size ===
      rows.length,
  );

export const demoOnboardingProfile = z.strictObject({
  ...fields,
  displayName: z.string().max(80),
  city: fields.city.optional(),
  teachSkills: teachOrLearn,
  learnSkills: teachOrLearn,
  availability: demoAvailabilityWindows,
});

export const demoOnboardingDraftInput = z.strictObject({
  step: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  profile: demoOnboardingProfile,
});

export type DemoOnboardingDraft = z.infer<typeof demoOnboardingDraftInput>;
