/**
 * Aturan rollover tahun ajaran. Murni fungsi (tanpa DB / React) supaya bisa dipakai
 * di server action maupun pratinjau di UI dengan hasil yang sama.
 */

export interface GradeInfo {
  id: string;
  code: string;
  order: number;
}

/** Tingkat berikutnya, atau null bila sudah tingkat tertinggi (lulus). */
export function nextGrade(grades: GradeInfo[], currentId: string): GradeInfo | null {
  const sorted = [...grades].sort((a, b) => a.order - b.order);
  const idx = sorted.findIndex((g) => g.id === currentId);
  if (idx === -1) return null;
  return sorted[idx + 1] ?? null;
}

/**
 * Nama kelas tahun depan: "X RPL 1" -> "XI RPL 1", "XI TKJ 2" -> "XII TKJ 2".
 * Bila nama tidak memuat kode tingkat, kode tujuan ditaruh di depan.
 */
export function nextClassroomName(
  name: string,
  fromCode: string,
  toCode: string
): string {
  const escaped = fromCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(^|\\s)${escaped}(?=\\s|$)`);
  if (re.test(name)) return name.replace(re, `$1${toCode}`);
  return `${toCode} ${name}`.trim();
}

export interface RolloverSourceClass {
  id: string;
  name: string;
  gradeLevelId: string;
  gradeCode: string;
  activeStudents: number;
}

export interface RolloverPlanRow {
  classroomId: string;
  fromName: string;
  students: number;
  /** null = lulus (alumni) */
  toName: string | null;
  toGradeCode: string | null;
}

export function buildRolloverPlan(
  classes: RolloverSourceClass[],
  grades: GradeInfo[]
): RolloverPlanRow[] {
  return classes.map((c) => {
    const next = nextGrade(grades, c.gradeLevelId);
    return {
      classroomId: c.id,
      fromName: c.name,
      students: c.activeStudents,
      toName: next ? nextClassroomName(c.name, c.gradeCode, next.code) : null,
      toGradeCode: next?.code ?? null,
    };
  });
}
