import { requireStudent } from "@/lib/session";
import { prisma } from "@/lib/db";
import {
  AchievementsWorkspace,
  type StudentAchievementItem,
} from "@/components/student/achievements-workspace";

export default async function StudentAchievementsPage() {
  const { student } = await requireStudent();

  const items = await prisma.achievement.findMany({
    where: { studentId: student.id },
    orderBy: { achievedAt: "desc" },
    include: { files: { select: { id: true, fileName: true, fileUrl: true } } },
  });

  const serialized: StudentAchievementItem[] = items.map((a) => ({
    id: a.id,
    title: a.title,
    description: a.description,
    category: a.category,
    eventName: a.eventName,
    achievedAt: a.achievedAt.toISOString(),
    level: a.level,
    verificationStatus: a.verificationStatus,
    verificationNotes: a.verificationNotes,
    files: a.files,
  }));

  return (
    <AchievementsWorkspace
      achievements={serialized}
      blobUploadEnabled={Boolean(process.env.BLOB_READ_WRITE_TOKEN)}
    />
  );
}
