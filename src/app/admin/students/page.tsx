import { requireSuperAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import {
  StudentsManager,
  type AdminStudentRow,
} from "@/components/admin/students-manager";

export default async function AdminStudentsPage() {
  await requireSuperAdmin();

  const [students, majors, gradeLevels, classrooms] = await Promise.all([
    prisma.student.findMany({
      where: { user: { deletedAt: null } },
      orderBy: [{ user: { name: "asc" } }, { nis: "asc" }],
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            accountStatus: true,
            mustChangePassword: true,
          },
        },
        major: { select: { code: true } },
        gradeLevel: { select: { code: true } },
        classroom: { select: { id: true, name: true } },
      },
    }),
    prisma.major.findMany({ orderBy: { code: "asc" } }),
    prisma.gradeLevel.findMany({ orderBy: { order: "asc" } }),
    prisma.classroom.findMany({
      where: { isActive: true, academicYear: { isCurrent: true } },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        majorId: true,
        gradeLevelId: true,
        major: { select: { code: true } },
        gradeLevel: { select: { code: true } },
      },
    }),
  ]);

  const sortedStudents = [...students].sort((a, b) =>
    a.user.name.localeCompare(b.user.name, "id", { sensitivity: "base" })
  );

  const rows: AdminStudentRow[] = sortedStudents.map((s) => ({
    id: s.id,
    userId: s.user.id,
    name: s.user.name,
    email: s.user.email,
    nis: s.nis,
    nisn: s.nisn,
    majorCode: s.major.code,
    gradeCode: s.gradeLevel.code,
    classroomId: s.classroom?.id ?? null,
    classroomName: s.classroom?.name ?? null,
    cohortYear: s.cohortYear,
    status: s.status,
    accountStatus: s.user.accountStatus,
    mustChangePassword: s.user.mustChangePassword,
  }));

  return (
    <StudentsManager
      students={rows}
      majors={majors}
      gradeLevels={gradeLevels}
      classrooms={classrooms.map((c) => ({
        id: c.id,
        name: c.name,
        majorId: c.majorId,
        gradeLevelId: c.gradeLevelId,
        majorCode: c.major.code,
        gradeCode: c.gradeLevel.code,
      }))}
    />
  );
}
