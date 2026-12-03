import { requireSuperAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { NotificationList } from "@/components/shared/notification-list";

export default async function AdminNotificationsPage() {
  const { user } = await requireSuperAdmin();

  const notifications = await prisma.notification.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 60,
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
          Pemberitahuan sistem, laporan baru, pengajuan guru, dan verifikasi
          prestasi.
        </p>
      </div>

      <NotificationList
        items={notifications.map((n) => ({
          id: n.id,
          type: n.type,
          title: n.title,
          message: n.message,
          link: n.link,
          createdAt: n.createdAt.toISOString(),
        }))}
        emptyDescription="Belum ada notifikasi yang diterima."
      />
    </div>
  );
}
