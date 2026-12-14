import type { DemoDiscipline } from "@/src/contracts/demo-profile";

export type DemoSkillCategory =
  "design" | "data" | "programming" | "languages" | "other";

export function classifyDemoSkill(skill: string): DemoSkillCategory {
  const value = skill.toLowerCase();
  if (/figma|design|illustration|video|дизайн|бейне/.test(value))
    return "design";
  if (/sql|excel|data|chart|statistic|статист|дерек/.test(value)) return "data";
  if (/python|javascript|typescript|html|css|программ/.test(value))
    return "programming";
  if (/english|russian|kazakh|англий|ағылшын|қазақ/.test(value))
    return "languages";
  return "other";
}

export function classifyDemoDiscipline(skill: string): DemoDiscipline {
  const base = classifyDemoSkill(skill);
  if (base !== "other") return base;
  if (/swift|react|web dev|kotlin|git|mobile dev/i.test(skill))
    return "programming";
  if (/interface accessibility|user experience|ui\/ux/i.test(skill))
    return "design";
  if (/market|brand|smm|seo|маркетинг|жарнама/i.test(skill)) return "marketing";
  if (/business|finance|entrepreneur|экономик|бизнес|қаржы/i.test(skill))
    return "business";
  if (
    /teaching|pedagog|education|tutoring|academic writing|педагог|оқыту/i.test(
      skill,
    )
  )
    return "education";
  return "other";
}
