import { requireSuperAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import {
  AchievementsVerifier,
  type AdminAchievementRow,
} from "@/components/admin/achievements-verifier";

export default async function AdminAchievementsPage() {
  await requireSuperAdmin();

  const achievements = await prisma.achievement.findMany({
    orderBy: [{ verificationStatus: "asc" }, { createdAt: "desc" }],
    include: {
      student: {
        include: {
          user: { select: { name: true } },
          classroom: { select: { name: true } },
          major: { select: { code: true } },
        },
      },
      files: { select: { id: true, fileName: true, fileUrl: true } },
    },
  });

  const rows: AdminAchievementRow[] = achievements.map((a) => ({
    id: a.id,
    studentName: a.student.user.name,
    studentNis: a.student.nis,
    classroomName: a.student.classroom?.name ?? null,
    majorCode: a.student.major.code,
    title: a.title,
    description: a.description,
    category: a.category,
    eventName: a.eventName,
    level: a.level,
    achievedAt: a.achievedAt.toISOString(),
    verificationStatus: a.verificationStatus,
    verificationNotes: a.verificationNotes,
    files: a.files,
  }));

  return <AchievementsVerifier achievements={rows} />;
}
