import { requireSuperAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { AdminAnnouncementsClient } from "@/components/admin/admin-announcements-client";

export default async function AdminAnnouncementsPage() {
  await requireSuperAdmin();

  const [announcements, majors, gradeLevels, classrooms, teachers] =
    await Promise.all([
      prisma.announcement.findMany({ orderBy: { createdAt: "desc" } }),
      prisma.major.findMany({ orderBy: { code: "asc" } }),
      prisma.gradeLevel.findMany({ orderBy: { order: "asc" } }),
      prisma.classroom.findMany({
        where: { isActive: true, academicYear: { isCurrent: true } },
        orderBy: { name: "asc" },
      }),
      prisma.teacher.findMany({
        where: { user: { accountStatus: "ACTIVE", deletedAt: null } },
        include: { user: { select: { name: true } } },
      }),
    ]);

  return (
    <AdminAnnouncementsClient
      announcements={announcements.map((a) => ({
        id: a.id,
        title: a.title,
        content: a.content,
        targetType: a.targetType,
        priority: a.priority,
        publishAt: a.publishAt.toISOString(),
        expiresAt: a.expiresAt ? a.expiresAt.toISOString() : null,
      }))}
      majors={majors}
      gradeLevels={gradeLevels}
      classrooms={classrooms}
      teachers={teachers.map((t) => ({ id: t.id, name: t.user.name }))}
    />
  );
}
