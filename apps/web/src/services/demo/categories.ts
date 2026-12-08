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
