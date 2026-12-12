export function presentedLessonTitle(skill: string): string {
  // Rehearsal fixtures suffix their skill names with an eight-digit identifier.
  // Keep the stored skill intact for matching and agreement lookups.
  return skill.replace(/\s+[\da-f]{8}$/i, "");
}
