import { requireStudent } from "@/lib/session";
import { prisma } from "@/lib/db";
import { NotificationList } from "@/components/shared/notification-list";

export default async function StudentNotificationsPage() {
  const { user } = await requireStudent();

  const notifications = await prisma.notification.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  if (notifications.some((n) => !n.isRead)) {
    await prisma.notification.updateMany({
      where: { userId: user.id, isRead: false },
      data: { isRead: true },
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Notifikasi</h1>
        <p className="text-sm text-muted-foreground">
          Pemberitahuan tugas baru, deadline, penilaian, feedback guru, dan pengumuman sekolah.
        </p>
      </div>

      <NotificationList
        emptyDescription="Semua pemberitahuan akademik Anda akan muncul di sini."
        items={notifications.map((n) => ({
          id: n.id,
          type: n.type,
          title: n.title,
          message: n.message,
          link: n.link,
          createdAt: n.createdAt.toISOString(),
        }))}
      />
    </div>
  );
}
