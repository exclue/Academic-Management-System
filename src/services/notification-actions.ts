"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/session";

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
