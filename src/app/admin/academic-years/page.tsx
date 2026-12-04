import { requireSuperAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { AcademicYearsManager } from "@/components/admin/academic-years-manager";
import {
  getRealTimeAcademicPeriod,
  validateSemesterActivationTime,
} from "@/lib/academic-calendar";

/** Saran tahun ajaran berikutnya yang realistis dan sesuai kalender real-time. */
function suggestNextYear(
  current: { name: string; startDate: Date; endDate: Date } | undefined,
  existingNames: Set<string>,
  now: Date
) {
  const period = getRealTimeAcademicPeriod(now);
  // Prioritaskan tahun ajaran berjalan real-time bila belum ada
  if (!existingNames.has(period.academicYearName)) {
    const y = period.schoolStartYear;
    return {
      name: `${y}/${y + 1}`,
      startDate: `${y}-07-13`,
      endDate: `${y + 1}-06-19`,
    };
  }
  if (!current) {
    const y = period.schoolStartYear;
    return {
      name: `${y}/${y + 1}`,
      startDate: `${y}-07-13`,
      endDate: `${y + 1}-06-19`,
    };
  }
  const m = current.name.match(/(\d{4})\s*\/\s*(\d{4})/);
  if (m) {
    const y = Number(m[1]) + 1;
    return {
      name: `${y}/${y + 1}`,
      startDate: `${y}-07-13`,
      endDate: `${y + 1}-06-19`,
    };
  }
  const nextStart = new Date(current.startDate);
  nextStart.setFullYear(nextStart.getFullYear() + 1);
  const nextEnd = new Date(current.endDate);
  nextEnd.setFullYear(nextEnd.getFullYear() + 1);
  return {
    name: `${current.name} (baru)`,
    startDate: nextStart.toISOString().slice(0, 10),
    endDate: nextEnd.toISOString().slice(0, 10),
  };
}

export default async function AdminAcademicYearsPage() {
  await requireSuperAdmin();
  const now = new Date();
  const realPeriod = getRealTimeAcademicPeriod(now);

  const [years, grades, classes] = await Promise.all([
    prisma.academicYear.findMany({
      orderBy: { startDate: "desc" },
      include: { semesters: { orderBy: { number: "asc" } } },
    }),
    prisma.gradeLevel.findMany({ orderBy: { order: "asc" } }),
    prisma.classroom.findMany({
      where: {
        isActive: true,
        academicYear: { isCurrent: true },
      },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        gradeLevelId: true,
        gradeLevel: { select: { code: true } },
        students: {
          where: { status: "ACTIVE", user: { deletedAt: null } },
          select: { id: true, nis: true, user: { select: { name: true } } },
        },
      },
    }),
  ]);

  const current = years.find((y) => y.isCurrent) ?? years[0];
  const existingNames = new Set(years.map((y) => y.name));
  const currentSem = current?.semesters.find((s) => s.isCurrent);
  const canRecoverToRealTime =
    existingNames.has(realPeriod.academicYearName) &&
    (current?.name !== realPeriod.academicYearName ||
      currentSem?.number !== realPeriod.semesterNumber);

  return (
    <AcademicYearsManager
      realTimeInfo={{
        nowIso: now.toISOString(),
        academicYearName: realPeriod.academicYearName,
        semesterLabel: realPeriod.semesterLabel,
        canRecoverToRealTime,
      }}
      years={years.map((y) => {
        const isPastYear =
          y.endDate.getFullYear() < realPeriod.maxAllowedEndYear ||
          Boolean(current && y.startDate < current.startDate);
        return {
          id: y.id,
          name: y.name,
          startDate: y.startDate.toISOString(),
          endDate: y.endDate.toISOString(),
          isCurrent: y.isCurrent,
          promotionApplied: y.promotionApplied,
          semesters: y.semesters.map((s) => {
            const check = isPastYear
              ? {
                  valid: false as const,
                  error: `Tahun ajaran ${y.name} sudah lewat dan tidak dapat dibuka kembali.`,
                }
              : validateSemesterActivationTime(
                  {
                    startDate: s.startDate,
                    label: s.name,
                    academicYearName: y.name,
                    endYear: y.endDate.getFullYear(),
                  },
                  now
                );
            return {
              id: s.id,
              name: s.name,
              number: s.number,
              isCurrent: s.isCurrent,
              startDate: s.startDate.toISOString(),
              lockReason: check.valid ? null : check.error,
            };
          }),
        };
      })}
      grades={grades.map((g) => ({ id: g.id, code: g.code, order: g.order }))}
      sourceClasses={classes.map((c) => ({
        id: c.id,
        name: c.name,
        gradeLevelId: c.gradeLevelId,
        gradeCode: c.gradeLevel.code,
        activeStudents: c.students.length,
      }))}
      students={classes.flatMap((c) =>
        c.students.map((s) => ({
          studentId: s.id,
          name: s.user.name,
          nis: s.nis,
          classroomId: c.id,
          classroomName: c.name,
        }))
      )}
      suggested={suggestNextYear(current, existingNames, now)}
    />
  );
}
