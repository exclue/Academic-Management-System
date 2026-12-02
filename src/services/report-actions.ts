"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentSession, requireSuperAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import {
  consumePersistentRateLimit,
  formatRetryDuration,
} from "@/lib/rate-limit";
import type { ActionResult } from "@/services/admin-actions";
import type {
  SchoolReportCategory,
  SchoolReportStatus,
} from "@/generated/prisma/client";

const reportAttachmentSchema = z
  .string()
  .trim()
  .min(1, "Foto bukti laporan wajib dilampirkan")
  .refine(
    (val) =>
      val.startsWith("/api/files/") ||
      val.startsWith("http://") ||
      val.startsWith("https://"),
    "Format file foto bukti tidak valid"
  );

const reportCreateSchema = z.object({
  category: z.enum([
    "SCHOOL_ENVIRONMENT",
    "COUNSELING_BK",
    "ACADEMIC_ISSUE",
    "FACILITY",
    "OTHER",
  ]),
  title: z.string().trim().min(4, "Judul minimal 4 karakter").max(150),
  description: z
    .string()
    .trim()
    .min(10, "Deskripsi laporan minimal 10 karakter")
    .max(3000),
  attachmentUrl: reportAttachmentSchema,
  attachmentName: z.string().trim().max(200).optional().or(z.literal("")),
});

export async function submitSchoolReportAction(input: {
  category: SchoolReportCategory;
  title: string;
  description: string;
  attachmentUrl: string;
  attachmentName?: string;
}): Promise<ActionResult> {
  const session = await getCurrentSession();
  if (!session) {
    return { success: false, error: "Sesi tidak ditemukan. Silakan login ulang." };
  }

  const parsed = reportCreateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data laporan tidak valid",
    };
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    include: {
      studentProfile: { select: { classroomId: true } },
    },
  });

  if (!user || user.deletedAt || user.accountStatus !== "ACTIVE") {
    return { success: false, error: "Akun tidak aktif." };
  }

  // Anti-spam rate limit for reports: max 3 reports per 10 mins -> 15-minute cooldown (exempt SUPER_ADMIN)
  if (user.role !== "SUPER_ADMIN") {
    const rl = await consumePersistentRateLimit({
      key: `school-report:${user.id}`,
      maxAttempts: 3,
      windowMs: 10 * 60_000,
      blockDurationMs: 15 * 60_000,
    });
    if (!rl.allowed) {
      return {
        success: false,
        error: `Anda terlalu sering mengirim laporan. Pengiriman laporan dibatasi sementara selama ${formatRetryDuration(rl.retryAfterSeconds)}.`,
      };
    }
  }

  await prisma.schoolReport.create({
    data: {
      reporterUserId: user.id,
      reporterRole: user.role,
      classroomId: user.studentProfile?.classroomId ?? null,
      category: parsed.data.category,
      title: parsed.data.title,
      description: parsed.data.description,
      attachmentUrl: parsed.data.attachmentUrl,
      attachmentName: parsed.data.attachmentName || "Foto Bukti Laporan",
      status: "OPEN",
    },
  });

  revalidatePath("/student/reports");
  revalidatePath("/teacher/reports");
  revalidatePath("/admin/activity-logs");
  return { success: true };
}

export async function respondSchoolReportAction(input: {
  id: string;
  status: SchoolReportStatus;
  adminResponse: string;
}): Promise<ActionResult> {
  const { user: admin } = await requireSuperAdmin();

  const existing = await prisma.schoolReport.findUnique({
    where: { id: input.id },
  });
  if (!existing) {
    return { success: false, error: "Laporan tidak ditemukan." };
  }

  const trimmedResponse = input.adminResponse.trim();

  await prisma.$transaction(async (tx) => {
    await tx.schoolReport.update({
      where: { id: input.id },
      data: {
        status: input.status,
        adminResponse: trimmedResponse || existing.adminResponse,
        respondedById: admin.id,
        respondedAt: new Date(),
      },
    });

    await tx.notification.create({
      data: {
        userId: existing.reporterUserId,
        type: "SYSTEM",
        title: "Pembaruan Laporan Sekolah / BK",
        message: trimmedResponse
          ? `Tanggapan untuk "${existing.title}": ${trimmedResponse.slice(0, 120)}`
          : `Status laporan "${existing.title}" diperbarui menjadi ${input.status}.`,
        link:
          existing.reporterRole === "TEACHER"
            ? "/teacher/reports"
            : "/student/reports",
      },
    });
  });

  revalidatePath("/admin/activity-logs");
  revalidatePath("/student/reports");
  revalidatePath("/teacher/reports");
  return { success: true };
}
