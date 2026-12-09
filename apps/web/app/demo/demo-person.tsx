import styles from "./demo-workspace.module.css";

const portraits: Record<string, string> = {
  "Aisha Demo": "aisha",
  "Arsen Demo": "arsen",
};

export function DemoAvatar({
  name,
  synthetic,
}: {
  name: string;
  synthetic?: boolean;
}) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toLocaleUpperCase();
  const tone =
    Array.from(name).reduce(
      (sum, letter) => sum + (letter.codePointAt(0) ?? 0),
      0,
    ) % 3;
  const portrait = synthetic ? portraits[name] : undefined;
  return portrait ? (
    <span
      className={styles.personPhoto}
      data-portrait={portrait}
      aria-hidden="true"
    />
  ) : (
    <span className={styles.personAvatar} data-tone={tone} aria-hidden="true">
      {initials}
    </span>
  );
}
