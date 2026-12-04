"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireAuth, requireSuperAdmin } from "@/lib/session";

interface ActionResult {
  success: boolean;
  error?: string;
  count?: number;
}

function revalidateNotificationPages() {
  for (const path of [
    "/student/notifications",
    "/student/dashboard",
    "/teacher/notifications",
    "/teacher/dashboard",
    "/admin/notifications",
    "/admin/dashboard",
    "/admin/announcements",
  ]) {
    revalidatePath(path);
  }
}

/** Hapus satu notifikasi milik user yang sedang login. */
export async function deleteNotificationAction(
  id: string
): Promise<ActionResult> {
  const { user } = await requireAuth();
  const res = await prisma.notification.deleteMany({
    where: { id, userId: user.id },
  });
  revalidateNotificationPages();
  return { success: true, count: res.count };
}

/** Hapus / tutup satu item pada panel Pembaruan dashboard (notifikasi, pengumuman, atau laporan). */
export async function dismissFeedItemAction(
  feedKey: string
): Promise<ActionResult> {
  const { user } = await requireAuth();
  if (feedKey.startsWith("n-")) {
    const id = feedKey.slice(2);
    await prisma.notification.deleteMany({
      where: { id, userId: user.id },
    });
  } else {
    await prisma.feedDismissal.upsert({
      where: { userId_feedKey: { userId: user.id, feedKey } },
      create: { userId: user.id, feedKey },
      update: {},
    });
  }
  revalidateNotificationPages();
  return { success: true };
}

/** Hapus / bersihkan semua item yang tampil pada panel Pembaruan dashboard milik user. */
export async function dismissAllFeedItemsAction(
  feedKeys: string[]
): Promise<ActionResult> {
  const { user } = await requireAuth();
  const notifIds = feedKeys
    .filter((k) => k.startsWith("n-"))
    .map((k) => k.slice(2));
  const otherKeys = feedKeys.filter((k) => !k.startsWith("n-"));

  await prisma.$transaction(async (tx) => {
    if (notifIds.length > 0) {
      await tx.notification.deleteMany({
        where: { id: { in: notifIds }, userId: user.id },
      });
    }
    if (otherKeys.length > 0) {
      await tx.feedDismissal.createMany({
        data: otherKeys.map((feedKey) => ({ userId: user.id, feedKey })),
        skipDuplicates: true,
      });
    }
  });
  revalidateNotificationPages();
  return { success: true, count: feedKeys.length };
}

/** Khusus Super Admin: hapus pengumuman secara permanen dari seluruh dashboard & daftar pengumuman. */
export async function deleteAnnouncementCompletelyAction(
  announcementId: string
): Promise<ActionResult> {
  await requireSuperAdmin();
  await prisma.announcement.delete({ where: { id: announcementId } });
  revalidateNotificationPages();
  revalidatePath("/teacher/announcements");
  return { success: true };
}

/** Hapus beberapa notifikasi terpilih (hanya milik sendiri). */
export async function deleteNotificationsAction(
  ids: string[]
): Promise<ActionResult> {
  const { user } = await requireAuth();
  if (ids.length === 0) return { success: true, count: 0 };
  const res = await prisma.notification.deleteMany({
    where: { id: { in: ids.slice(0, 200) }, userId: user.id },
  });
  revalidateNotificationPages();
  return { success: true, count: res.count };
}

/** Hapus semua notifikasi milik user yang sedang login. */
export async function deleteAllNotificationsAction(): Promise<ActionResult> {
  const { user } = await requireAuth();
  const res = await prisma.notification.deleteMany({
    where: { userId: user.id },
  });
  revalidateNotificationPages();
  return { success: true, count: res.count };
}
