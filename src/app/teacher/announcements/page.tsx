import { requireTeacher } from "@/lib/session";
import { prisma } from "@/lib/db";
import { TeacherAnnouncementsClient } from "@/components/teacher/teacher-announcements";

export default async function TeacherAnnouncementsPage() {
  const { user, teacher } = await requireTeacher();

  const [taught, homeroomClasses, announcements] = await Promise.all([
    prisma.teacherAssignment.findMany({
      where: {
        teacherId: teacher.id,
        isActive: true,
        academicYear: { isCurrent: true },
        classroom: { isActive: true },
      },
      include: { classroom: { select: { id: true, name: true } } },
    }),
    prisma.classroom.findMany({
      where: {
        homeroomTeacherId: teacher.id,
        isActive: true,
        academicYear: { isCurrent: true },
      },
      select: { id: true, name: true },
    }),
    prisma.announcement.findMany({
      where: { createdById: user.id },
      orderBy: { createdAt: "desc" },
      include: { targetClassroom: { select: { name: true } } },
    }),
  ]);

  const classMap = new Map<string, string>();
  for (const hc of homeroomClasses) classMap.set(hc.id, hc.name);
  for (const t of taught) classMap.set(t.classroom.id, t.classroom.name);

  return (
    <TeacherAnnouncementsClient
      classrooms={Array.from(classMap.entries()).map(([id, name]) => ({
        id,
        name,
      }))}
      announcements={announcements.map((a) => ({
        id: a.id,
        title: a.title,
        content: a.content,
        classroomName: a.targetClassroom?.name ?? null,
        priority: a.priority,
        createdAt: a.createdAt.toISOString(),
      }))}
    />
  );
}
