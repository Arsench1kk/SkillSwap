import Image from "next/image";
import type { ReactNode } from "react";
import {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  Braces,
  BriefcaseBusiness,
  FileSpreadsheet,
  GraduationCap,
  Languages,
  Megaphone,
  PenTool,
  type LucideIcon,
} from "lucide-react";
import { Avatar } from "@/components/pearl/primitives";
import type { DemoDiscipline } from "@/src/contracts/demo-profile";
import { classifyDemoDiscipline } from "@/src/services/demo/categories";
export { classifyDemoDiscipline } from "@/src/services/demo/categories";
import { demoPortrait } from "./demo-person";
import styles from "./demo-art.module.css";

const disciplineIcons: Record<DemoDiscipline, LucideIcon> = {
  programming: Braces,
  design: PenTool,
  data: BarChart3,
  business: BriefcaseBusiness,
  marketing: Megaphone,
  languages: Languages,
  education: GraduationCap,
  other: BookOpen,
};

export function DisciplineIcon({
  category,
  size = 18,
}: {
  category: DemoDiscipline;
  size?: number;
}) {
  const Icon = disciplineIcons[category];
  return <Icon size={size} aria-hidden="true" />;
}

export function ArtPortrait({
  name,
  synthetic,
  image,
  size = "md",
  className,
}: {
  name: string;
  synthetic?: boolean;
  image?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <span
      className={[styles.portrait, className].filter(Boolean).join(" ")}
      data-portrait-size={size}
    >
      <Avatar
        name={name}
        image={image}
        portrait={synthetic && !image ? demoPortrait(name) : undefined}
      />
    </span>
  );
}

const skillMarks = [
  ["python", /^python\b/i],
  ["figma", /^figma\b/i],
  ["swift", /^swift(?:ui)?\b/i],
  ["javascript", /^(javascript|js)\b/i],
  ["react", /^react\b/i],
  ["typescript", /^(typescript|ts)\b/i],
  ["kotlin", /^kotlin\b/i],
  ["html5", /^html5?\b/i],
  ["spreadsheet", /^(?:microsoft )?(?:excel|spreadsheets?)\b/i],
] as const;

export function SkillIcon({ skill }: { skill: string }) {
  const mark = skillMarks.find(([, pattern]) =>
    pattern.test(skill.trim()),
  )?.[0];
  if (mark === "spreadsheet") {
    return (
      <FileSpreadsheet
        size={16}
        className={styles.spreadsheet}
        aria-hidden="true"
      />
    );
  }
  if (mark) {
    return (
      <Image
        src={`/pearl/skills/${mark}.svg`}
        alt=""
        width={16}
        height={16}
        unoptimized
      />
    );
  }
  return <DisciplineIcon category={classifyDemoDiscipline(skill)} size={16} />;
}

export function SkillChip({
  skill,
  tone = "offer",
}: {
  skill: string;
  tone?: "offer" | "learn";
}) {
  return (
    <span className={styles.skill} data-tone={tone}>
      <SkillIcon skill={skill} />
      <span>{skill}</span>
    </span>
  );
}

export function DisciplineBanner({
  category,
  className,
}: {
  category: DemoDiscipline;
  className?: string;
}) {
  return (
    <div
      className={[styles.banner, className].filter(Boolean).join(" ")}
      data-discipline={category}
      aria-hidden="true"
    >
      <Image
        src={`/pearl/disciplines/${category}.svg`}
        alt=""
        fill
        sizes="(min-width: 740px) 420px, 100vw"
        unoptimized
      />
    </div>
  );
}

export function OpenPages({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={[styles.openPages, className].filter(Boolean).join(" ")}
      data-art="open-pages"
    >
      {children}
    </div>
  );
}

export function PearlPair({
  single = false,
  phase = "held",
  className,
}: {
  single?: boolean;
  phase?: "held" | "closing" | "released";
  className?: string;
}) {
  return (
    <span
      className={[styles.pearls, className].filter(Boolean).join(" ")}
      data-phase={phase}
      aria-hidden="true"
    >
      <Image
        className={styles.pearlFirst}
        src="/pearl/satin-pearl.webp"
        alt=""
        width={768}
        height={768}
        loading="eager"
        unoptimized
      />
      {!single && (
        <Image
          className={styles.pearlSecond}
          src="/landing/assets/coins/a-back.webp"
          alt=""
          width={768}
          height={768}
          loading="eager"
          unoptimized
        />
      )}
    </span>
  );
}

export function TrustCircle({
  confirmed,
  total,
  label,
  showCount = true,
}: {
  confirmed: number;
  total: number;
  label: string;
  showCount?: boolean;
}) {
  const complete = confirmed >= total && total > 0;
  return (
    <span
      className={styles.trust}
      role="img"
      aria-label={label}
      data-confirmed={confirmed}
    >
      <PearlPair
        single={total === 1}
        phase={complete ? "released" : confirmed > 0 ? "closing" : "held"}
      />
      {showCount && (
        <span className={styles.trustCaption} aria-hidden="true">
          {confirmed}/{total}
        </span>
      )}
    </span>
  );
}

export function ExchangeDirection({ className }: { className?: string }) {
  return (
    <span
      className={[styles.direction, className].filter(Boolean).join(" ")}
      aria-hidden="true"
    >
      <ArrowLeftRight size={20} />
    </span>
  );
}

export function KoiMotion({
  pending,
  found = false,
}: {
  pending: boolean;
  found?: boolean;
}) {
  return (
    <span
      className={styles.koi}
      data-pending={pending}
      data-found={found}
      aria-hidden="true"
    >
      <span className={styles.pond} />
      <span className={styles.ripples} />
      <span className={styles.koiBlue}>
        <span className={styles.fish} />
        <span className={styles.reflection} />
      </span>
      <span className={styles.koiPearl}>
        <span className={styles.fish} />
        <span className={styles.reflection} />
      </span>
    </span>
  );
}
