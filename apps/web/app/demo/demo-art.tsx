import Image from "next/image";
import {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  Braces,
  BriefcaseBusiness,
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
  size = "md",
  className,
}: {
  name: string;
  synthetic?: boolean;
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
        portrait={synthetic ? demoPortrait(name) : undefined}
      />
    </span>
  );
}

export function SkillChip({
  skill,
  tone = "offer",
}: {
  skill: string;
  tone?: "offer" | "learn";
}) {
  const Icon = disciplineIcons[classifyDemoDiscipline(skill)];
  return (
    <span className={styles.skill} data-tone={tone}>
      <Icon size={15} aria-hidden="true" />
      <span>{skill}</span>
    </span>
  );
}

const motifs: Record<DemoDiscipline, string> = {
  programming:
    "M18 21h100l45 45h92l54-54h156 M0 59h82l68 64h115l43-39h84l45 39h79 M44 149h84l100-100h72 M352 12v76l76 76 M176 0v40l46 46h84",
  design:
    "M0 39h480 M0 98h480 M0 156h480 M87 0v170 M219 0v170 M352 0v170 M31 155l91-127 90 127z M215 140c23-63 80-124 149-104s76 84 38 111",
  data: "M7 142l76-67 87 51 91-79 77 71 112-92 M83 75v84 M170 126v36 M261 47v109 M338 118v43 M450 26v137 M0 161h480",
  business:
    "M8 145l107-52 101 31 121-96 130 39 M45 154v-44h43v44 M148 154V65h52v89 M253 154V98h48v56 M364 154V38h54v116",
  marketing:
    "M0 138q52-84 129-87t124 67T480 93 M0 100q55-73 124-63t133 45T480 60 M0 159q70-50 130-46t130 31t220-16",
  languages:
    "M0 46h480 M0 111h480 M82 152l38-104 41 104 M101 114h41 M231 79q-57-50-87 1t38 68q31-4 45-30 M296 46v106 M357 50v102m0-55q42-63 76-10v65",
  education:
    "M0 142q118-97 240-6q119-91 240 6 M0 129q118-97 240-6q119-91 240 6 M0 115q118-97 240-6q119-91 240 6 M240 110v49",
  other:
    "M-23 147q111-182 242-73t281-56 M-20 166q123-159 234-69t285-60 M-20 187q130-151 234-65t285-62",
};

export function DisciplineBanner({
  category,
  className,
}: {
  category: DemoDiscipline;
  className?: string;
}) {
  const Icon = disciplineIcons[category];
  return (
    <div
      className={[styles.banner, className].filter(Boolean).join(" ")}
      data-discipline={category}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 480 170"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <path d={motifs[category]} vectorEffect="non-scaling-stroke" />
      </svg>
      <Icon size={32} strokeWidth={1.5} />
    </div>
  );
}

export function TrustCircle({
  confirmed,
  total,
  label,
}: {
  confirmed: number;
  total: number;
  label: string;
}) {
  const fraction = total > 0 ? Math.min(1, confirmed / total) : 0;
  return (
    <span className={styles.trust} role="img" aria-label={label}>
      <svg viewBox="0 0 88 88" aria-hidden="true">
        <circle className={styles.trustTrack} cx="44" cy="44" r="35" />
        <circle
          className={styles.trustFill}
          cx="44"
          cy="44"
          r="35"
          pathLength="100"
          strokeDasharray={`${fraction * 100} 100`}
          transform="rotate(-90 44 44)"
        />
      </svg>
      <span aria-hidden="true">
        {confirmed}/{total}
      </span>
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

export function KoiMotion({ pending }: { pending: boolean }) {
  return (
    <span className={styles.koi} data-pending={pending} aria-hidden="true">
      <span className={styles.ripples} />
      <span className={styles.koiPair}>
        <Image
          className={styles.koiBlue}
          src="/pearl/koi-a.svg"
          alt=""
          width={104}
          height={104}
        />
        <Image
          className={styles.koiOchre}
          src="/pearl/koi-a.svg"
          alt=""
          width={104}
          height={104}
        />
      </span>
    </span>
  );
}
