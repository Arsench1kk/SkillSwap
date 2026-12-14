import type {
  DemoProfile,
  DemoPublicProfile,
} from "@/src/contracts/demo-profile";
import type { DemoMatchCandidate } from "@/src/contracts/demo-match";

function normalized(value: string): string {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#.]+/gu, " ")
    .replace(/\.(?=\s|$)/g, "")
    .trim();
}

const excelNames = new Set([
  "excel",
  "microsoft excel",
  "эксель",
  "ексель",
  "майкрософт эксель",
  "майкрософт ексель",
  "микрософт эксель",
]);

export function matchSkillKey(value: string) {
  const key = normalized(value);
  return excelNames.has(key) ? "excel" : key;
}

const excelIntent = [
  / (?:excel|[эе]ксел[ьяею]) /u,
  / (?:spreadsheets?|pivot tables?|tables and formula(?:s|e)?) /u,
  / (?:электронн(?:ая|ые|ых|ыми)|сводн(?:ая|ые|ых)) таблиц(?:а|ы|ах|ами)? /u,
  / таблиц[ыау]? и формул[ыау]? /u,
  / (?:электронд(?:ық|ы) кесте[\p{L}]*|кесте[\p{L}]* мен формула[\p{L}]*) /u,
];

const skillAliases: ReadonlyMap<string, readonly string[]> = new Map([
  [
    "figma",
    [
      "app screen",
      "wireframes",
      "prototype an app",
      "экран приложения",
      "макет интерфейса",
      "қолданба экраны",
    ],
  ],
  [
    "sql",
    [
      "database queries",
      "query a database",
      "запросы к базе",
      "дерекқор сұраулары",
    ],
  ],
]);

export function interpretLearningGoal(
  goal: string,
  knownSkills: readonly string[],
): string | null {
  const intentSeparator =
    /(?:→|->|\b(?:want|need|hope) to\b|\bto learn\b|\blearn\b|\bstudy\b|хочу изучить|хочу |изучить|освоить|үйренгім келеді|үйрену)/giu;
  const segments = goal.split(intentSeparator).map(normalized).filter(Boolean);
  const target = ` ${segments.at(-1) ?? ""} `;
  const skills = [...new Set(knownSkills)].sort((a, b) => b.length - a.length);
  const explicitSkill = skills.find((skill) =>
    target.includes(` ${normalized(skill)} `),
  );
  if (explicitSkill) return explicitSkill;
  if (excelIntent.some((term) => term.test(target))) {
    const excel = skills.find((skill) => matchSkillKey(skill) === "excel");
    if (excel) return excel;
  }
  return (
    skills.find((skill) =>
      skillAliases
        .get(normalized(skill))
        ?.some((alias) => target.includes(` ${alias} `)),
    ) ?? null
  );
}

export function rankDemoMatches(
  profile: DemoProfile,
  catalog: readonly DemoPublicProfile[],
  learningSkill: string,
  accepts: (candidate: DemoMatchCandidate) => boolean = () => true,
): DemoMatchCandidate[] {
  const goal = normalized(learningSkill);
  const goalKey = matchSkillKey(goal);
  const canTeach = new Map(
    profile.teachSkills.map(({ name }) => [matchSkillKey(name), name]),
  );
  const candidates: DemoMatchCandidate[] = [];
  for (const partner of catalog) {
    if (partner.id === profile.id || partner.availability.length === 0)
      continue;
    const lesson =
      partner.teachSkills.find(({ name }) => normalized(name) === goal) ??
      partner.teachSkills.find(({ name }) => matchSkillKey(name) === goalKey);
    if (!lesson) continue;
    const reciprocal =
      partner.learnSkills
        .map(({ name }) => canTeach.get(matchSkillKey(name)))
        .find((skill) => skill !== undefined) ?? null;
    const toMinute = (clock: string) =>
      Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
    const sharedAvailability = profile.availability.flatMap((a) =>
      partner.availability.flatMap((b) => {
        if (a.day !== b.day) return [];
        const start = a.start < b.start ? b.start : a.start;
        const end = a.end < b.end ? a.end : b.end;
        return toMinute(end) - toMinute(start) >= 45
          ? [{ day: a.day, start, end }]
          : [];
      }),
    );
    const sharedLanguage = profile.languages.some((language) =>
      partner.languages.includes(language),
    );
    const factors = {
      goal: 40,
      mutual: reciprocal ? 25 : 0,
      time: sharedAvailability.length ? 15 : 0,
      language: sharedLanguage ? 10 : 0,
      reliability: 5,
    };
    const raw =
      factors.goal +
      factors.mutual +
      factors.time +
      factors.language +
      factors.reliability;
    const candidate: DemoMatchCandidate = {
      id: partner.id,
      bookable: partner.bookable,
      availability: partner.availability,
      synthetic: partner.synthetic,
      sharedAvailability,
      name: partner.displayName,
      city: partner.city,
      kind: reciprocal ? "SWAP" : "LESSON",
      score: reciprocal ? raw : Math.round((raw * 100) / 75),
      teach: reciprocal,
      learn: lesson.name,
      factors,
      saved: partner.saved,
      level: lesson.level,
    };
    if (accepts(candidate)) candidates.push(candidate);
  }
  return candidates
    .sort(
      (a, b) =>
        Number(b.bookable) - Number(a.bookable) ||
        Number(b.kind === "SWAP") - Number(a.kind === "SWAP") ||
        b.score - a.score ||
        a.name.localeCompare(b.name),
    )
    .slice(0, 20);
}
