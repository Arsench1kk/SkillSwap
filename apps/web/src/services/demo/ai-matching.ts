import { z } from "zod";
import { demoAiLevel } from "@/src/contracts/demo-ai";
import { demoMatchInput } from "@/src/contracts/demo-match";
import type {
  DemoProfile,
  DemoPublicProfile,
} from "@/src/contracts/demo-profile";
import { demoAiJson, isSafeLearningText } from "./deepseek";
import { interpretLearningGoal, rankDemoMatches } from "./matching";

export function catalogLearningSkills(
  catalog: readonly DemoPublicProfile[],
  ownProfileId: string,
): string[] {
  return [
    ...new Set(
      catalog.flatMap((profile) =>
        profile.id !== ownProfileId && profile.availability.length > 0
          ? profile.teachSkills
              .map(({ name }) => name)
              .filter(isSafeLearningText)
          : [],
      ),
    ),
  ].sort();
}

export async function findDemoMatches(
  accountId: string,
  profile: DemoProfile,
  catalog: readonly DemoPublicProfile[],
  input: z.infer<typeof demoMatchInput>,
) {
  const skills = catalogLearningSkills(catalog, profile.id);
  const localSkill = input.skill ?? interpretLearningGoal(input.goal, skills);
  const offered = skills.slice(0, 100);
  // Keep explicitly recognized skills even if the demo catalog grows.
  if (
    localSkill &&
    skills.includes(localSkill) &&
    !offered.includes(localSkill)
  )
    offered.unshift(localSkill);
  const fixedSkill = input.skill
    ? offered.find(
        (skill) => skill.toLowerCase() === input.skill?.toLowerCase(),
      )
    : undefined;
  const live =
    offered.length && (!input.skill || fixedSkill)
      ? await demoAiJson({
          accountId,
          mode: input.mode,
          locale: input.locale,
          instruction:
            'Extract the learning intent. Choose one exact catalog skill, or null if unrelated or unclear. If a selected skill exists, keep it. Use the learner’s existing skills and stated interests only to personalize the exercise. Match the requested goal before the stored interests. Never recommend or invent people. JSON example: {"skill":"Figma","focus":"Make a reusable layout for one screen.","level":"beginner"}. Choose level beginner, intermediate, advanced, or null if unknown.',
          data: {
            goal: input.goal,
            skills: offered,
            selectedSkill: fixedSkill,
            canTeach: profile.teachSkills.filter(({ name }) =>
              isSafeLearningText(name),
            ),
            learningInterests: profile.learnSkills.filter(({ name }) =>
              isSafeLearningText(name),
            ),
          },
          schema: z.strictObject({
            skill: z
              .string()
              .refine(
                (skill) =>
                  offered.includes(skill) &&
                  (!fixedSkill || skill === fixedSkill),
              )
              .nullable(),
            focus: z.string().trim().min(1).max(180),
            level: demoAiLevel.nullable(),
          }),
        })
      : { mode: "local" as const };
  const interpretedSkill =
    input.skill ?? (live.mode === "live" ? live.value.skill : localSkill);
  const candidates = interpretedSkill
    ? rankDemoMatches(profile, catalog, interpretedSkill)
    : [];

  return {
    engine: live.mode,
    fallback:
      live.mode === "local" && "fallback" in live ? live.fallback : undefined,
    intent:
      live.mode === "live"
        ? { focus: live.value.focus, level: live.value.level }
        : undefined,
    interpretedSkill,
    candidates,
  };
}
