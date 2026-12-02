import Link from "next/link";
import { format } from "date-fns";
import { Bell } from "lucide-react";
import { requireStudent } from "@/lib/session";
import { prisma } from "@/lib/db";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";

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
          Pemberitahuan tugas baru, deadline, penilaian, feedback guru, dan
          pengumuman sekolah.
        </p>
      </div>

      {notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="Belum ada notifikasi"
          description="Semua pemberitahuan akademik Anda akan muncul di sini."
        />
      ) : (
        <div className="divide-y divide-border rounded-xl border border-border bg-card">
          {notifications.map((n) => (
            <div
              key={n.id}
              className="flex items-center justify-between gap-4 p-4"
            >
              <div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{n.type}</Badge>
                  <span className="font-medium text-sm">{n.title}</span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{n.message}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {format(n.createdAt, "dd MMM yyyy, HH:mm")}
                </p>
              </div>
              {n.link ? (
                <Button asChild size="sm" variant="outline">
                  <Link href={n.link}>Buka</Link>
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
