import { z } from "zod";
import { demoAiLevel } from "@/src/contracts/demo-ai";
import {
  demoMatchInput,
  type DemoMatchCandidate,
} from "@/src/contracts/demo-match";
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

// These supported refinements have observable meanings in the current catalog.
function refinement(clause: string) {
  const text = clause.normalize("NFKC").toLowerCase();
  const formats = {
    swap: /\bswap\b|mutual exchange|skill exchange|trade skills|обмен|алмас/,
    lesson:
      /one[- ]way|individual lesson|private lesson|отдельн[а-яё]+ урок|жеке сабақ/,
  };
  const format = formats.swap.test(text)
    ? "SWAP"
    : formats.lesson.test(text)
      ? "LESSON"
      : undefined;
  const time = /evenings?|вечер|кешке/.test(text)
    ? "evening"
    : /mornings?|утром|таңертең/.test(text)
      ? "morning"
      : undefined;
  const level = /advanced|продвинут|жоғары деңгей/.test(text)
    ? "advanced"
    : /intermediate|средн[а-яё]+ уров|орта деңгей/.test(text)
      ? "intermediate"
      : /beginner|начальн|бастапқы/.test(text)
        ? "beginner"
        : undefined;
  const mobile =
    /mobile (?:app|design|interface)|мобильн[а-яё]+ (?:дизайн|интерфейс)|мобильді (?:дизайн|қолданба)/.test(
      text,
    );
  return { format, time, level, mobile };
}

function matchesRefinement(
  candidate: DemoMatchCandidate,
  partner: DemoPublicProfile,
  selection: ReturnType<typeof refinement>,
) {
  if (selection.format && candidate.kind !== selection.format) return false;
  if (selection.level && candidate.level !== selection.level) return false;
  if (selection.time) {
    const shared = candidate.sharedAvailability ?? [];
    const fits = shared.some(({ start, end }) =>
      selection.time === "evening"
        ? end >= "17:45" && start <= "23:15"
        : start <= "11:15" && end >= "06:45",
    );
    if (!fits) return false;
  }
  if (selection.mobile) {
    const evidence = [
      partner.bio,
      ...partner.teachSkills.map(({ name }) => name),
    ].join(" ");
    if (!/mobile|ios|android|swift|flutter|мобильн|мобильді/i.test(evidence))
      return false;
  }
  return true;
}

export async function findDemoMatches(
  accountId: string,
  profile: DemoProfile,
  catalog: readonly DemoPublicProfile[],
  input: z.infer<typeof demoMatchInput>,
) {
  const skills = catalogLearningSkills(catalog, profile.id);
  const turns = [...(input.clarifications ?? [])];
  if (input.clarification) turns.push(input.clarification);
  const localSkill =
    input.skill ??
    turns.reduce(
      (skill, turn) => interpretLearningGoal(turn, skills) ?? skill,
      interpretLearningGoal(input.goal, skills),
    );
  const filters = turns.reduce((selection, turn) => {
    const clarified = refinement(turn);
    return {
      format: clarified.format ?? selection.format,
      time: clarified.time ?? selection.time,
      level: clarified.level ?? selection.level,
      mobile: clarified.mobile || selection.mobile,
    };
  }, refinement(input.goal));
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
    offered.length && (!input.skill || fixedSkill) && !input.partner
      ? await demoAiJson({
          flow: "match",
          accountId,
          mode: input.mode,
          locale: input.locale,
          instruction:
            'Extract the learning intent. Choose one exact catalog skill, or null if unrelated or unclear. If a selected skill exists, keep it. Use the learner’s existing skills and stated interests only to personalize the exercise. Match the requested goal before the stored interests. Refinements are oldest first. When they conflict, use the newer refinement. Never recommend or invent people. JSON example: {"skill":"Figma","focus":"Make a reusable layout for one screen.","level":"beginner"}. Choose level beginner, intermediate, advanced, or null if unknown.',
          data: {
            goal: input.goal,
            clarifications: turns,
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
  const byId = new Map(catalog.map((partner) => [partner.id, partner]));
  const candidates = interpretedSkill
    ? rankDemoMatches(profile, catalog, interpretedSkill, (candidate) => {
        const partner = byId.get(candidate.id);
        return !!partner && matchesRefinement(candidate, partner, filters);
      })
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
