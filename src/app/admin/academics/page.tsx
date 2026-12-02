import { requireSuperAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { AcademicsManager } from "@/components/admin/academics-manager";

export default async function AdminAcademicsPage() {
  await requireSuperAdmin();

  const [currentYear, majors, gradeLevels, classrooms, subjects, teachers] =
    await Promise.all([
      prisma.academicYear.findFirst({
        where: { isCurrent: true },
        select: { id: true, name: true },
      }),
      prisma.major.findMany({ orderBy: { code: "asc" } }),
      prisma.gradeLevel.findMany({ orderBy: { order: "asc" } }),
      prisma.classroom.findMany({
        where: { academicYear: { isCurrent: true } },
        orderBy: { name: "asc" },
        include: {
          major: { select: { code: true } },
          gradeLevel: { select: { code: true } },
          homeroomTeacher: {
            include: { user: { select: { name: true } } },
          },
          _count: { select: { students: true } },
        },
      }),
      prisma.subject.findMany({
        orderBy: { name: "asc" },
        include: {
          major: { select: { code: true } },
          _count: {
            select: {
              teacherAssignments: true,
              assignments: true,
              grades: true,
              roomSchedules: true,
            },
          },
        },
      }),
      prisma.teacher.findMany({
        where: { user: { accountStatus: "ACTIVE", deletedAt: null } },
        include: { user: { select: { name: true } } },
      }),
    ]);

  return (
    <AcademicsManager
      currentYear={currentYear}
      majors={majors}
      gradeLevels={gradeLevels}
      classrooms={classrooms.map((c) => ({
        id: c.id,
        name: c.name,
        majorCode: c.major.code,
        gradeCode: c.gradeLevel.code,
        capacity: c.capacity,
        studentCount: c._count.students,
        homeroomName: c.homeroomTeacher?.user.name ?? null,
      }))}
      subjects={subjects.map((s) => ({
        id: s.id,
        code: s.code,
        name: s.name,
        category: s.category,
        majorCode: s.major?.code ?? null,
        defaultWeight: s.defaultWeight,
        isActive: s.isActive,
        usage: {
          teachers: s._count.teacherAssignments,
          assignments: s._count.assignments,
          grades: s._count.grades,
          schedules: s._count.roomSchedules,
        },
      }))}
      teachers={teachers.map((t) => ({ id: t.id, name: t.user.name }))}
    />
  );
}
