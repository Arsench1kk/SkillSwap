import { Avatar } from "@/components/pearl/primitives";

const portraits: Record<string, "aisha" | "arsen"> = {
  "Aisha Demo": "aisha",
  "Arsen Demo": "arsen",
};

export function demoPortrait(name: string) {
  return Object.hasOwn(portraits, name) ? portraits[name] : undefined;
}

export function DemoAvatar({
  name,
  synthetic,
}: {
  name: string;
  synthetic?: boolean;
}) {
  return (
    <Avatar name={name} portrait={synthetic ? demoPortrait(name) : undefined} />
  );
}
