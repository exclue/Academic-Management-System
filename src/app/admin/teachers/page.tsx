import { requireSuperAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import {
  TeachersManager,
  type ActiveTeacherRow,
  type TeacherRegistrationRow,
} from "@/components/admin/teachers-manager";

export default async function AdminTeachersPage() {
  await requireSuperAdmin();

  const [registrations, teachers] = await Promise.all([
    prisma.teacherRegistration.findMany({
      orderBy: { createdAt: "desc" },
      include: { user: { select: { name: true, email: true } } },
    }),
    prisma.teacher.findMany({
      where: { user: { deletedAt: null } },
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { id: true, name: true, email: true, accountStatus: true } },
        _count: {
          select: {
            teacherAssignments: {
              where: {
                isActive: true,
                academicYear: { isCurrent: true },
                classroom: { isActive: true },
              },
            },
          },
        },
        homeroomClasses: {
          where: { isActive: true, academicYear: { isCurrent: true } },
          orderBy: { name: "asc" },
          select: { id: true, name: true },
        },
      },
    }),
  ]);

  const regRows: TeacherRegistrationRow[] = registrations.map((r) => ({
    id: r.id,
    userId: r.userId,
    name: r.user.name,
    email: r.user.email,
    nipOrNuptk: r.nipOrNuptk,
    requestedSubjects: r.requestedSubjects,
    lastEducation: r.lastEducation,
    status: r.status,
    rejectionReason: r.rejectionReason,
    createdAt: r.createdAt.toISOString(),
  }));

  const teacherRows: ActiveTeacherRow[] = teachers.map((t) => ({
    id: t.id,
    userId: t.user.id,
    name: t.user.name,
    email: t.user.email,
    nip: t.nip,
    specialtySubjects: t.specialtySubjects,
    accountStatus: t.user.accountStatus,
    assignmentsCount: t._count.teacherAssignments,
    homeroomClasses: t.homeroomClasses.map((c) => ({ id: c.id, name: c.name })),
  }));

  return (
    <TeachersManager registrations={regRows} teachers={teacherRows} />
  );
}
