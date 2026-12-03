import type { TeacherAssignmentOverview } from "@/services/teacher-queries";

const DAY = 24 * 60 * 60 * 1000;
export const NEW_ASSIGNMENT_DAYS = 3;
export const OLD_ASSIGNMENT_DAYS = 7;

export type AgeTag = "NEW" | "OLD" | null;
export type GradingTag =
  | "NO_SUBMISSION"
  | "NOT_ALL_GRADED"
  | "ALL_GRADED";

/** Tag umur tugas: baru (<= 3 hari) atau lama (> 7 hari sejak dikirim). */
export function getAgeTag(createdAtIso: string, now = Date.now()): AgeTag {
  const age = now - new Date(createdAtIso).getTime();
  if (age <= NEW_ASSIGNMENT_DAYS * DAY) return "NEW";
  if (age > OLD_ASSIGNMENT_DAYS * DAY) return "OLD";
  return null;
}

/** Tag status penilaian untuk satu tugas (semua kelas) atau satu kelas. */
export function getGradingTag(
  classes: Pick<
    TeacherAssignmentOverview["classes"][number],
    "submitted" | "pending"
  >[]
): GradingTag {
  const submitted = classes.reduce((a, c) => a + c.submitted, 0);
  const pending = classes.reduce((a, c) => a + c.pending, 0);
  if (submitted === 0) return "NO_SUBMISSION";
  return pending > 0 ? "NOT_ALL_GRADED" : "ALL_GRADED";
}
