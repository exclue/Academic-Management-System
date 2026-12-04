import { prisma } from "@/lib/db";
import { isRecent } from "@/lib/relative-time";

export type FeedCategory =
  | "ANNOUNCEMENT"
  | "TASK"
  | "GRADE"
  | "REPORT"
  | "SCHEDULE"
  | "OTHER";

export interface FeedItem {
  id: string;
  category: FeedCategory;
  title: string;
  message: string;
  href: string | null;
  createdAt: string;
  isNew: boolean;
  priority?: "NORMAL" | "IMPORTANT" | "URGENT";
}

type FeedInput =
  | {
      role: "STUDENT";
      userId: string;
      student: {
        majorId: string;
        gradeLevelId: string;
        classroomId: string | null;
      };
    }
  | { role: "TEACHER"; userId: string; teacherId: string }
  | { role: "ADMIN"; userId: string };

const NOTIF_CATEGORY: Record<string, FeedCategory | null> = {
  ASSIGNMENT_NEW: "TASK",
  ASSIGNMENT_DEADLINE: "TASK",
  SUBMISSION_GRADED: "GRADE",
  SUBMISSION_REVISION: "GRADE",
  ACHIEVEMENT_VERIFIED: "OTHER",
  ANNOUNCEMENT: null, // sudah tampil sebagai pengumuman, jangan dobel
  TEACHER_APPROVAL: "OTHER",
  SCHEDULE_CHANGE: "SCHEDULE",
  SYSTEM: "OTHER",
};

/**
 * Gabungan pengumuman (sekolah/kelas) dan notifikasi pribadi (tugas, nilai, laporan, jadwal)
 * untuk panel "Pembaruan" di dashboard. Terbaru di atas.
 */
export async function getUpdatesFeed(
  input: FeedInput,
  limit = 40
): Promise<FeedItem[]> {
  const now = new Date();

  const announcementTargets =
    input.role === "STUDENT"
      ? [
          { targetType: "ALL_SCHOOL" as const },
          { targetType: "ALL_STUDENTS" as const },
          { targetType: "MAJOR" as const, targetMajorId: input.student.majorId },
          {
            targetType: "GRADE_LEVEL" as const,
            targetGradeLevelId: input.student.gradeLevelId,
          },
          ...(input.student.classroomId
            ? [
                {
                  targetType: "CLASSROOM" as const,
                  targetClassroomId: input.student.classroomId,
                },
              ]
            : []),
        ]
      : input.role === "TEACHER"
        ? [
            { targetType: "ALL_SCHOOL" as const },
            { targetType: "ALL_TEACHERS" as const },
            { targetType: "TEACHER" as const, targetTeacherId: input.teacherId },
          ]
        : null; // admin: semua pengumuman

  const [announcements, notifications, reports, dismissals] = await Promise.all([
    prisma.announcement.findMany({
      where: {
        isPublished: true,
        publishAt: { lte: now },
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        ...(announcementTargets ? { AND: [{ OR: announcementTargets }] } : {}),
      },
      orderBy: { publishAt: "desc" },
      take: limit,
      include: { createdBy: { select: { name: true } } },
    }),
    prisma.notification.findMany({
      where: { userId: input.userId },
      orderBy: { createdAt: "desc" },
      take: limit,
    }),
    input.role === "ADMIN"
      ? prisma.schoolReport.findMany({
          orderBy: { createdAt: "desc" },
          take: 15,
          include: { reporter: { select: { name: true } } },
        })
      : Promise.resolve([]),
    prisma.feedDismissal.findMany({
      where: { userId: input.userId },
      select: { feedKey: true },
    }),
  ]);

  const dismissedSet = new Set(dismissals.map((d) => d.feedKey));
  const items: FeedItem[] = [];

  for (const a of announcements) {
    items.push({
      id: `a-${a.id}`,
      category: "ANNOUNCEMENT",
      title: a.title,
      message: a.content,
      href:
        input.role === "TEACHER"
          ? "/teacher/announcements"
          : input.role === "ADMIN"
            ? "/admin/announcements"
            : null,
      createdAt: a.publishAt.toISOString(),
      isNew: isRecent(a.publishAt, now),
      priority: a.priority,
    });
  }

  for (const n of notifications) {
    let category = NOTIF_CATEGORY[n.type] ?? null;
    if (n.link && n.link.includes("/reports")) category = "REPORT";
    if (!category) continue;
    items.push({
      id: `n-${n.id}`,
      category,
      title: n.title,
      message: n.message,
      href: n.link,
      createdAt: n.createdAt.toISOString(),
      isNew: !n.isRead || isRecent(n.createdAt, now),
    });
  }

  for (const r of reports) {
    items.push({
      id: `r-${r.id}`,
      category: "REPORT",
      title: r.title,
      message: `${r.reporter.name}: ${r.description}`,
      href: "/admin/reports",
      createdAt: r.createdAt.toISOString(),
      isNew: r.status === "OPEN" && isRecent(r.createdAt, now),
    });
  }

  return items
    .filter((item) => !dismissedSet.has(item.id))
    .sort((x, y) => y.createdAt.localeCompare(x.createdAt))
    .slice(0, limit);
}
