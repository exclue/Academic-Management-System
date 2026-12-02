"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/session";

export async function updateProfilePhotoAction(imageUrl: string | null) {
  const { user } = await requireAuth();

  if (
    imageUrl !== null &&
    imageUrl !== "" &&
    !imageUrl.startsWith("/api/files/") &&
    !/^https?:\/\/.+/i.test(imageUrl)
  ) {
    return {
      success: false,
      error: "Tautan foto profil tidak valid.",
    };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { image: imageUrl || null },
  });

  revalidatePath("/student", "layout");
  revalidatePath("/teacher", "layout");
  revalidatePath("/admin", "layout");
  revalidatePath("/student/profile");
  revalidatePath("/teacher/profile");
  return { success: true };
}
