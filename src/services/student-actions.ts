"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireStudent } from "@/lib/session";
import { logActivity } from "@/lib/audit";
import {
  consumePersistentRateLimit,
  formatRetryDuration,
} from "@/lib/rate-limit";
import {
  achievementSchema,
  studentProfileUpdateSchema,
  submissionSchema,
} from "@/schemas";
import type { ActionResult } from "@/services/admin-actions";

// ==================== ASSIGNMENT SUBMISSION ====================

export async function submitAssignmentByStudentAction(
  assignmentId: string,
  input: unknown
): Promise<ActionResult> {
  const { user, student } = await requireStudent();
  const parsed = submissionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data pengumpulan tidak valid",
    };
  }

  if (!student.classroomId) {
    return {
      success: false,
      error: "Anda belum ditempatkan pada kelas aktif.",
    };
  }

  const assignment = await prisma.assignment.findFirst({
    where: {
      id: assignmentId,
      status: "PUBLISHED",
      classes: { some: { classroomId: student.classroomId } },
    },
  });

  if (!assignment) {
    return {
      success: false,
      error: "Tugas tidak ditemukan untuk kelas Anda.",
    };
  }

  const validTeaching = await prisma.teacherAssignment.findFirst({
    where: {
      teacherId: assignment.teacherId,
      subjectId: assignment.subjectId,
      classroomId: student.classroomId,
      isActive: true,
    },
    select: { id: true },
  });
  if (!validTeaching) {
    return {
      success: false,
      error: "Tugas tidak berasal dari guru mata pelajaran kelas Anda.",
    };
  }

  const d = parsed.data;
  if (!d.isDraft) {
    const rl = await consumePersistentRateLimit({
      key: `student-submit:${user.id}`,
      maxAttempts: 10,
      windowMs: 5 * 60_000,
      blockDurationMs: 2 * 60_000,
    });
    if (!rl.allowed) {
      return {
        success: false,
        error: `Terlalu banyak percobaan pengiriman tugas. Coba lagi dalam ${formatRetryDuration(rl.retryAfterSeconds)}.`,
      };
    }
  }
  if (!d.isDraft) {
    if (
      assignment.submissionType === "TEXT_ONLY" &&
      !d.textAnswer?.trim()
    ) {
      return { success: false, error: "Tugas ini mewajibkan jawaban teks." };
    }
    if (assignment.submissionType === "FILE_ONLY" && !d.fileUrl?.trim()) {
      return { success: false, error: "Tugas ini mewajibkan lampiran file." };
    }
    if (!d.textAnswer?.trim() && !d.fileUrl?.trim()) {
      return {
        success: false,
        error: "Tuliskan jawaban atau unggah lampiran terlebih dahulu.",
      };
    }
  }

  const existing = await prisma.submission.findUnique({
    where: {
      assignmentId_studentId: { assignmentId, studentId: student.id },
    },
  });

  if (existing?.status === "GRADED") {
    return {
      success: false,
      error: "Tugas sudah dinilai dan tidak dapat diubah lagi.",
    };
  }

  const now = new Date();
  const isPastDeadline = now > assignment.dueDate;
  const isRevision = existing?.status === "REVISION_REQUESTED";

  if (
    !d.isDraft &&
    isPastDeadline &&
    assignment.latePolicy === "DISALLOW" &&
    !isRevision
  ) {
    return {
      success: false,
      error:
        "Tenggat waktu sudah lewat dan guru tidak mengizinkan pengumpulan terlambat.",
    };
  }

  const nextStatus = d.isDraft
    ? "IN_PROGRESS"
    : isPastDeadline && !isRevision
      ? "LATE_SUBMITTED"
      : "SUBMITTED";

  await prisma.$transaction(async (tx) => {
    const sub = await tx.submission.upsert({
      where: {
        assignmentId_studentId: { assignmentId, studentId: student.id },
      },
      create: {
        assignmentId,
        studentId: student.id,
        classroomId: student.classroomId!,
        textAnswer: d.textAnswer || null,
        status: nextStatus,
        isLate: !d.isDraft && isPastDeadline,
        submittedAt: d.isDraft ? null : now,
      },
      update: {
        textAnswer: d.textAnswer || null,
        status: nextStatus,
        isLate: !d.isDraft && (isPastDeadline || existing?.isLate || false),
        submittedAt: d.isDraft ? existing?.submittedAt : now,
      },
    });

    if (d.fileUrl) {
      await tx.submissionFile.create({
        data: {
          submissionId: sub.id,
          fileName: d.fileName || "Lampiran Jawaban",
          fileUrl: d.fileUrl,
          mimeType: d.mimeType || "application/octet-stream",
          fileSize: d.fileSize || 0,
        },
      });
    }
  });

  if (!d.isDraft) {
    await logActivity({
      actorId: user.id,
      action: isPastDeadline ? "SUBMISSION_LATE" : "SUBMISSION_SUBMITTED",
      entityType: "Submission",
      entityId: assignmentId,
      summary: `${user.name} mengumpulkan tugas "${assignment.title}" (${nextStatus}).`,
    });
  }

  revalidatePath(`/student/assignments/${assignmentId}`);
  revalidatePath("/student/assignments");
  revalidatePath("/student/dashboard");
  revalidatePath("/teacher/submissions");
  return { success: true };
}

// ==================== PROFILE ====================

export async function updateStudentProfileAction(
  input: unknown
): Promise<ActionResult> {
  const { user, student } = await requireStudent();
  const parsed = studentProfileUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data profil tidak valid",
    };
  }

  const d = parsed.data;
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { name: d.name },
    });
    await tx.student.update({
      where: { id: student.id },
      data: {
        birthPlace: d.birthPlace || null,
        birthDate: d.birthDate ? new Date(d.birthDate) : null,
        phone: d.phone || null,
        address: d.address || null,
        bio: d.bio || null,
        interests: d.interests || null,
        skills: d.skills || null,
      },
    });
  });

  revalidatePath("/student/profile");
  revalidatePath("/student/dashboard");
  return { success: true };
}

// ==================== NON-ACADEMIC ACHIEVEMENTS ====================

export async function saveAchievementAction(
  input: unknown,
  achievementId?: string
): Promise<ActionResult> {
  const { user, student } = await requireStudent();

  const rl = await consumePersistentRateLimit({
    key: `student-achievement:${user.id}`,
    maxAttempts: 5,
    windowMs: 5 * 60_000,
    blockDurationMs: 3 * 60_000,
  });
  if (!rl.allowed) {
    return {
      success: false,
      error: `Terlalu sering mengirim pencapaian. Coba lagi dalam ${formatRetryDuration(rl.retryAfterSeconds)}.`,
    };
  }

  const parsed = achievementSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data pencapaian tidak valid",
    };
  }

  const d = parsed.data;
  if (!d.certificateUrl?.trim()) {
    return {
      success: false,
      error: "Foto bukti sertifikat/prestasi wajib dilampirkan.",
    };
  }

  const detectedMime = d.certificateUrl.toLowerCase().endsWith(".png")
    ? "image/png"
    : d.certificateUrl.toLowerCase().endsWith(".webp")
      ? "image/webp"
      : "image/jpeg";

  if (achievementId) {
    const owned = await prisma.achievement.findFirst({
      where: { id: achievementId, studentId: student.id },
    });
    if (!owned) {
      return { success: false, error: "Pencapaian tidak ditemukan." };
    }

    await prisma.$transaction(async (tx) => {
      await tx.achievement.update({
        where: { id: achievementId },
        data: {
          title: d.title,
          description: d.description,
          category: d.category,
          eventName: d.eventName,
          achievedAt: new Date(d.achievedAt),
          level: d.level,
          verificationStatus: "PENDING", // Re-verify upon edit
        },
      });
      await tx.achievementFile.deleteMany({ where: { achievementId } });
      await tx.achievementFile.create({
        data: {
          achievementId,
          fileName: d.certificateName || "Foto Bukti Prestasi",
          fileUrl: d.certificateUrl,
          mimeType: detectedMime,
          fileSize: 0,
        },
      });
    });

    revalidatePath("/student/achievements");
    revalidatePath("/student/profile");
    revalidatePath("/admin/achievements");
    return { success: true };
  }

  await prisma.achievement.create({
    data: {
      studentId: student.id,
      title: d.title,
      description: d.description,
      category: d.category,
      eventName: d.eventName,
      achievedAt: new Date(d.achievedAt),
      level: d.level,
      verificationStatus: "PENDING",
      files: {
        create: {
          fileName: d.certificateName || "Foto Bukti Prestasi",
          fileUrl: d.certificateUrl,
          mimeType: detectedMime,
          fileSize: 0,
        },
      },
    },
  });

  await logActivity({
    actorId: user.id,
    action: "ACHIEVEMENT_ADDED",
    entityType: "Achievement",
    summary: `${user.name} menambahkan pencapaian "${d.title}".`,
  });

  revalidatePath("/student/achievements");
  revalidatePath("/student/profile");
  revalidatePath("/admin/achievements");
  return { success: true };
}

export async function deleteAchievementAction(
  achievementId: string
): Promise<ActionResult> {
  const { student } = await requireStudent();
  const deleted = await prisma.achievement.deleteMany({
    where: { id: achievementId, studentId: student.id },
  });
  if (deleted.count === 0) {
    return { success: false, error: "Pencapaian tidak ditemukan." };
  }
  revalidatePath("/student/achievements");
  revalidatePath("/student/profile");
  return { success: true };
}
