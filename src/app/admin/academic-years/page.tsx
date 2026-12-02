import { requireSuperAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { AcademicYearsManager } from "@/components/admin/academic-years-manager";

export default async function AdminAcademicYearsPage() {
  await requireSuperAdmin();

  const [years, activeStudents, gradeLevels, majors, allClassrooms] =
    await Promise.all([
      prisma.academicYear.findMany({
        orderBy: { startDate: "desc" },
        include: {
          semesters: { orderBy: { number: "asc" } },
        },
      }),
      prisma.student.findMany({
        where: { status: "ACTIVE", user: { deletedAt: null } },
        include: {
          user: { select: { name: true } },
          gradeLevel: { select: { code: true } },
          major: { select: { code: true } },
          classroom: { select: { name: true } },
        },
      }),
      prisma.gradeLevel.findMany({ orderBy: { order: "asc" } }),
      prisma.major.findMany({ orderBy: { code: "asc" } }),
      prisma.classroom.findMany({
        where: { isActive: true },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          academicYearId: true,
          gradeLevelId: true,
          majorId: true,
        },
      }),
    ]);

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
      activeStudents={activeStudents.map((s) => ({
        studentId: s.id,
        name: s.user.name,
        nis: s.nis,
        currentGradeCode: s.gradeLevel.code,
        currentMajorId: s.majorId,
        currentMajorCode: s.major.code,
        currentClassroomId: s.classroomId,
        currentClassroomName: s.classroom?.name ?? null,
      }))}
      gradeLevels={gradeLevels}
      majors={majors}
      allClassrooms={allClassrooms}
    />
  );
}
