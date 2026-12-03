import { requireSuperAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { AcademicYearsManager } from "@/components/admin/academic-years-manager";

/** "2026/2027" -> "2027/2028" dan tanggalnya digeser satu tahun. */
function suggestNextYear(
  current: { name: string; startDate: Date; endDate: Date } | undefined
) {
  const shift = (d: Date) => {
    const n = new Date(d);
    n.setFullYear(n.getFullYear() + 1);
    return n.toISOString().slice(0, 10);
  };
  if (!current) {
    const y = new Date().getFullYear();
    return {
      name: `${y}/${y + 1}`,
      startDate: `${y}-07-13`,
      endDate: `${y + 1}-06-19`,
    };
  }
  const m = current.name.match(/(\d{4})\s*\/\s*(\d{4})/);
  return {
    name: m ? `${Number(m[1]) + 1}/${Number(m[2]) + 1}` : `${current.name} (baru)`,
    startDate: shift(current.startDate),
    endDate: shift(current.endDate),
  };
}

export default async function AdminAcademicYearsPage() {
  await requireSuperAdmin();

  const [years, grades, classes] = await Promise.all([
    prisma.academicYear.findMany({
      orderBy: { startDate: "desc" },
      include: { semesters: { orderBy: { number: "asc" } } },
    }),
    prisma.gradeLevel.findMany({ orderBy: { order: "asc" } }),
    prisma.classroom.findMany({
      where: {
        isActive: true,
        students: { some: { status: "ACTIVE", user: { deletedAt: null } } },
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

  return (
    <AcademicYearsManager
      years={years.map((y) => ({
        id: y.id,
        name: y.name,
        startDate: y.startDate.toISOString(),
        endDate: y.endDate.toISOString(),
        isCurrent: y.isCurrent,
        promotionApplied: y.promotionApplied,
        semesters: y.semesters.map((s) => ({
          id: s.id,
          name: s.name,
          number: s.number,
          isCurrent: s.isCurrent,
        })),
      }))}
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
      suggested={suggestNextYear(current)}
    />
  );
}
