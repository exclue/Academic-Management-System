"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireTeacher } from "@/lib/session";
import { logActivity } from "@/lib/audit";
import {
  consumePersistentRateLimit,
  formatRetryDuration,
} from "@/lib/rate-limit";
import {
  assignmentCreateSchema,
  gradeSchema,
  teacherProfileUpdateSchema,
} from "@/schemas";
import type { ActionResult } from "@/services/admin-actions";

// ==================== PROFILE ====================

export async function updateTeacherProfileAction(
  input: unknown
): Promise<ActionResult> {
  const { user, teacher } = await requireTeacher();
  const parsed = teacherProfileUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data profil tidak valid",
    };
  }

  const d = parsed.data;
  const cleanNip = d.nip?.trim() || null;
  const cleanNuptk = d.nuptk?.trim() || null;

  if (cleanNip) {
    const dupNip = await prisma.teacher.findFirst({
      where: {
        id: { not: teacher.id },
        OR: [{ nip: cleanNip }, { nuptk: cleanNip }],
      },
      select: { id: true },
    });
    if (dupNip) {
      return {
        success: false,
        error: `NIP ${cleanNip} sudah terdaftar pada guru lain.`,
      };
    }
  }

  if (cleanNuptk) {
    const dupNuptk = await prisma.teacher.findFirst({
      where: {
        id: { not: teacher.id },
        OR: [{ nuptk: cleanNuptk }, { nip: cleanNuptk }],
      },
      select: { id: true },
    });
    if (dupNuptk) {
      return {
        success: false,
        error: `NUPTK ${cleanNuptk} sudah terdaftar pada guru lain.`,
      };
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { name: d.name },
    });
    await tx.teacher.update({
      where: { id: teacher.id },
      data: {
        nip: cleanNip,
        nuptk: cleanNuptk,
        phone: d.phone || null,
        lastEducation: d.lastEducation || null,
        yearsExperience: d.yearsExperience ?? null,
        bio: d.bio || null,
      },
    });
  });

  revalidatePath("/teacher/profile");
  revalidatePath("/teacher/dashboard");
  return { success: true };
}

// ==================== ASSIGNMENTS ====================

export async function saveTeacherAssignmentAction(
  input: unknown,
  assignmentId?: string
): Promise<ActionResult<{ id: string }>> {
  const { user, teacher } = await requireTeacher();
  const parsed = assignmentCreateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data tugas tidak valid",
    };
  }

  const d = parsed.data;

  // Verify teacher actually teaches ALL targeted (subjectId, classroomId) pairs!
  const allowedAssignments = await prisma.teacherAssignment.findMany({
    where: {
      teacherId: teacher.id,
      subjectId: d.subjectId,
      classroomId: { in: d.classroomIds },
      isActive: true,
      academicYear: { isCurrent: true },
      classroom: { isActive: true },
    },
    select: { classroomId: true },
  });

  const allowedSet = new Set(allowedAssignments.map((a) => a.classroomId));
  const unauthorized = d.classroomIds.filter((cid) => !allowedSet.has(cid));
  if (unauthorized.length > 0) {
    return {
      success: false,
      error:
        "Anda hanya dapat membuat tugas untuk mata pelajaran dan kelas yang menjadi tanggung jawab Anda.",
    };
  }

  if (assignmentId) {
    const existing = await prisma.assignment.findFirst({
      where: { id: assignmentId, teacherId: teacher.id },
    });
    if (!existing) {
      return { success: false, error: "Tugas tidak ditemukan" };
    }

    await prisma.$transaction(async (tx) => {
      await tx.assignment.update({
        where: { id: assignmentId },
        data: {
          title: d.title,
          description: d.description,
          instructions: d.instructions || null,
          subjectId: d.subjectId,
          semesterId: d.semesterId,
          startAt: d.startAt ? new Date(d.startAt) : existing.startAt,
          dueDate: new Date(d.dueDate),
          maxScore: d.maxScore,
          weight: d.weight,
          assignmentType: d.assignmentType,
          submissionType: d.submissionType,
          latePolicy: d.latePolicy,
          latePenaltyPercent: d.latePenaltyPercent,
          status: d.status,
        },
      });

      await tx.assignmentClass.deleteMany({ where: { assignmentId } });
      await tx.assignmentClass.createMany({
        data: d.classroomIds.map((classroomId) => ({
          assignmentId,
          classroomId,
        })),
      });
    });

    await logActivity({
      actorId: user.id,
      action: "ASSIGNMENT_UPDATED",
      entityType: "Assignment",
      entityId: assignmentId,
      summary: `Memperbarui tugas "${d.title}".`,
    });

    revalidatePath("/teacher/assignments");
    revalidatePath(`/teacher/assignments/${assignmentId}`);
    revalidatePath("/teacher/gradebook");
    return { success: true, data: { id: assignmentId } };
  }

  const created = await prisma.$transaction(async (tx) => {
    const asg = await tx.assignment.create({
      data: {
        teacherId: teacher.id,
        subjectId: d.subjectId,
        semesterId: d.semesterId,
        title: d.title,
        description: d.description,
        instructions: d.instructions || null,
        startAt: d.startAt ? new Date(d.startAt) : new Date(),
        dueDate: new Date(d.dueDate),
        maxScore: d.maxScore,
        weight: d.weight,
        assignmentType: d.assignmentType,
        submissionType: d.submissionType,
        latePolicy: d.latePolicy,
        latePenaltyPercent: d.latePenaltyPercent,
        status: d.status,
        classes: {
          create: d.classroomIds.map((classroomId) => ({ classroomId })),
        },
        ...(d.attachmentUrl
          ? {
              attachments: {
                create: {
                  fileName: d.attachmentName || "Lampiran Tugas",
                  fileUrl: d.attachmentUrl,
                  mimeType: "application/octet-stream",
                  fileSize: 0,
                },
              },
            }
          : {}),
      },
    });

    if (d.status === "PUBLISHED") {
      const targetStudents = await tx.student.findMany({
        where: {
          classroomId: { in: d.classroomIds },
          status: "ACTIVE",
        },
        select: { userId: true },
      });

      if (targetStudents.length > 0) {
        await tx.notification.createMany({
          data: targetStudents.map((s) => ({
            userId: s.userId,
            type: "ASSIGNMENT_NEW",
            title: "Tugas Baru",
            message: `${user.name} membagikan tugas "${d.title}".`,
            link: `/student/assignments/${asg.id}`,
            dedupeKey: `asg-new:${asg.id}`,
          })),
          skipDuplicates: true,
        });
      }
    }

    return asg;
  });

  await logActivity({
    actorId: user.id,
    action: "ASSIGNMENT_CREATED",
    entityType: "Assignment",
    entityId: created.id,
    summary: `Membuat tugas "${d.title}" untuk ${d.classroomIds.length} kelas.`,
  });

  revalidatePath("/teacher/assignments");
  revalidatePath("/teacher/gradebook");
  revalidatePath("/teacher/dashboard");
  revalidatePath("/student/assignments");
  return { success: true, data: { id: created.id } };
}

export async function archiveTeacherAssignmentAction(
  assignmentId: string
): Promise<ActionResult> {
  const { user, teacher } = await requireTeacher();
  const updated = await prisma.assignment.updateMany({
    where: { id: assignmentId, teacherId: teacher.id },
    data: { status: "ARCHIVED" },
  });
  if (updated.count === 0) {
    return { success: false, error: "Tugas tidak ditemukan" };
  }
  await logActivity({
    actorId: user.id,
    action: "ASSIGNMENT_ARCHIVED",
    entityType: "Assignment",
    entityId: assignmentId,
    summary: `Mengarsipkan tugas (${assignmentId}).`,
  });
  revalidatePath("/teacher/assignments");
  return { success: true };
}

// ==================== SUBMISSION GRADING & GRADE HISTORY ====================

export async function gradeSubmissionByTeacherAction(
  submissionId: string,
  input: unknown
): Promise<ActionResult> {
  const { user, teacher } = await requireTeacher();
  const parsed = gradeSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data penilaian tidak valid",
    };
  }

  const submission = await prisma.submission.findUnique({
    where: { id: submissionId },
    include: {
      assignment: true,
      student: { select: { id: true, userId: true, classroomId: true } },
      grade: true,
    },
  });

  if (!submission || submission.assignment.teacherId !== teacher.id) {
    return {
      success: false,
      error: "Pengumpulan tidak ditemukan atau bukan tanggung jawab Anda.",
    };
  }

  // Strict cross-check: teacher must actively teach this subject in the student's classroom
  const authorizedTeaching = await prisma.teacherAssignment.findFirst({
    where: {
      teacherId: teacher.id,
      subjectId: submission.assignment.subjectId,
      classroomId: submission.student.classroomId ?? submission.classroomId,
      isActive: true,
    },
    select: { id: true },
  });
  if (!authorizedTeaching) {
    return {
      success: false,
      error:
        "Anda tidak terdaftar sebagai guru mata pelajaran ini pada kelas siswa tersebut.",
    };
  }

  const d = parsed.data;
  if (d.rawScore > submission.assignment.maxScore) {
    return {
      success: false,
      error: `Nilai melebihi batas maksimal (${submission.assignment.maxScore}).`,
    };
  }

  const penaltyMultiplier =
    submission.isLate &&
    submission.assignment.latePolicy === "ALLOW_WITH_PENALTY"
      ? Math.max(0, 1 - submission.assignment.latePenaltyPercent / 100)
      : 1;

  const finalScore = Number((d.rawScore * penaltyMultiplier).toFixed(1));

  await prisma.$transaction(async (tx) => {
    await tx.submission.update({
      where: { id: submissionId },
      data: {
        status: d.revisionRequested ? "REVISION_REQUESTED" : "GRADED",
      },
    });

    const prevGrade = submission.grade;
    const savedGrade = await tx.grade.upsert({
      where: { submissionId },
      create: {
        submissionId,
        assignmentId: submission.assignmentId,
        assignmentTitle: submission.assignment.title,
        assignmentType: submission.assignment.assignmentType,
        assignmentMaxScore: submission.assignment.maxScore,
        assignmentWeight: submission.assignment.weight,
        studentId: submission.studentId,
        subjectId: submission.assignment.subjectId,
        semesterId: submission.assignment.semesterId,
        gradedById: teacher.id,
        gradedByName: user.name,
        rawScore: d.rawScore,
        finalScore,
        feedback: d.feedback || null,
        revisionRequested: d.revisionRequested,
      },
      update: {
        gradedById: teacher.id,
        gradedByName: user.name,
        assignmentTitle: submission.assignment.title,
        assignmentType: submission.assignment.assignmentType,
        assignmentMaxScore: submission.assignment.maxScore,
        assignmentWeight: submission.assignment.weight,
        rawScore: d.rawScore,
        finalScore,
        feedback: d.feedback || null,
        revisionRequested: d.revisionRequested,
        gradedAt: new Date(),
      },
    });

    await tx.gradeHistory.create({
      data: {
        gradeId: savedGrade.id,
        previousScore: prevGrade?.finalScore ?? null,
        newScore: finalScore,
        previousFeedback: prevGrade?.feedback ?? null,
        newFeedback: d.feedback || null,
        changedById: user.id,
        reason:
          d.reason ||
          (prevGrade ? "Pembaruan nilai oleh guru" : "Penilaian awal"),
      },
    });

    await tx.notification.create({
      data: {
        userId: submission.student.userId,
        type: d.revisionRequested ? "SUBMISSION_REVISION" : "SUBMISSION_GRADED",
        title: d.revisionRequested
          ? "Revisi Tugas Diminta"
          : "Tugas Telah Dinilai",
        message: d.revisionRequested
          ? `${user.name} meminta revisi pada "${submission.assignment.title}".`
          : `"${submission.assignment.title}" memperoleh nilai ${finalScore}.`,
        link: `/student/assignments/${submission.assignmentId}`,
      },
    });
  });

  await logActivity({
    actorId: user.id,
    action: "SUBMISSION_GRADED",
    entityType: "Grade",
    entityId: submissionId,
    summary: `Menilai tugas "${submission.assignment.title}" (skor akhir: ${finalScore}).`,
  });

  revalidatePath("/teacher/submissions");
  revalidatePath(`/teacher/submissions/${submissionId}`);
  revalidatePath("/teacher/gradebook");
  revalidatePath("/teacher/dashboard");
  revalidatePath("/student/grades");
  return { success: true };
}

export async function bulkGradeSubmissionsAction(
  items: {
    submissionId: string;
    rawScore: number;
    feedback?: string;
  }[]
): Promise<ActionResult<{ updated: number }>> {
  const { user, teacher } = await requireTeacher();
  let updated = 0;

  for (const item of items) {
    if (Number.isNaN(item.rawScore) || item.rawScore < 0) continue;
    const sub = await prisma.submission.findUnique({
      where: { id: item.submissionId },
      include: { assignment: true, grade: true, student: true },
    });
    if (!sub || sub.assignment.teacherId !== teacher.id) continue;
    const authorizedTeaching = await prisma.teacherAssignment.findFirst({
      where: {
        teacherId: teacher.id,
        subjectId: sub.assignment.subjectId,
        classroomId: sub.student.classroomId ?? sub.classroomId,
        isActive: true,
      },
      select: { id: true },
    });
    if (!authorizedTeaching) continue;
    if (item.rawScore > sub.assignment.maxScore) continue;

    const penaltyMultiplier =
      sub.isLate && sub.assignment.latePolicy === "ALLOW_WITH_PENALTY"
        ? Math.max(0, 1 - sub.assignment.latePenaltyPercent / 100)
        : 1;
    const finalScore = Number((item.rawScore * penaltyMultiplier).toFixed(1));

    await prisma.$transaction(async (tx) => {
      await tx.submission.update({
        where: { id: sub.id },
        data: { status: "GRADED" },
      });
      const saved = await tx.grade.upsert({
        where: { submissionId: sub.id },
        create: {
          submissionId: sub.id,
          assignmentId: sub.assignmentId,
          assignmentTitle: sub.assignment.title,
          assignmentType: sub.assignment.assignmentType,
          assignmentMaxScore: sub.assignment.maxScore,
          assignmentWeight: sub.assignment.weight,
          studentId: sub.studentId,
          subjectId: sub.assignment.subjectId,
          semesterId: sub.assignment.semesterId,
          gradedById: teacher.id,
          gradedByName: user.name,
          rawScore: item.rawScore,
          finalScore,
          feedback: item.feedback || null,
        },
        update: {
          gradedById: teacher.id,
          gradedByName: user.name,
          assignmentTitle: sub.assignment.title,
          assignmentType: sub.assignment.assignmentType,
          assignmentMaxScore: sub.assignment.maxScore,
          assignmentWeight: sub.assignment.weight,
          rawScore: item.rawScore,
          finalScore,
          feedback: item.feedback ?? sub.grade?.feedback ?? null,
          gradedAt: new Date(),
        },
      });
      await tx.gradeHistory.create({
        data: {
          gradeId: saved.id,
          previousScore: sub.grade?.finalScore ?? null,
          newScore: finalScore,
          changedById: user.id,
          reason: "Bulk grading",
        },
      });
    });

    updated += 1;
  }

  await logActivity({
    actorId: user.id,
    action: "BULK_GRADING_APPLIED",
    entityType: "Grade",
    summary: `Melakukan bulk grading untuk ${updated} pengumpulan siswa.`,
  });

  revalidatePath("/teacher/submissions");
  revalidatePath("/teacher/gradebook");
  revalidatePath("/teacher/dashboard");
  return { success: true, data: { updated } };
}

export async function upsertGradeFromGradebookAction(input: {
  assignmentId: string;
  studentId: string;
  classroomId: string;
  rawScore: number;
  reason?: string;
}): Promise<ActionResult> {
  const { user, teacher } = await requireTeacher();

  const [assignment, authorizedTeaching, studentInClass] = await Promise.all([
    prisma.assignment.findFirst({
      where: {
        id: input.assignmentId,
        teacherId: teacher.id,
        classes: { some: { classroomId: input.classroomId } },
      },
    }),
    prisma.teacherAssignment.findFirst({
      where: {
        teacherId: teacher.id,
        classroomId: input.classroomId,
        isActive: true,
      },
      select: { id: true, subjectId: true },
    }),
    prisma.student.findFirst({
      where: {
        id: input.studentId,
        classroomId: input.classroomId,
        status: "ACTIVE",
      },
      select: { id: true },
    }),
  ]);
  if (!assignment) {
    return { success: false, error: "Tugas tidak ditemukan untuk kelas ini." };
  }
  if (!authorizedTeaching) {
    return {
      success: false,
      error: "Anda bukan guru mata pelajaran yang ditugaskan untuk kelas ini.",
    };
  }
  const exactSubjectMatch = await prisma.teacherAssignment.findFirst({
    where: {
      teacherId: teacher.id,
      subjectId: assignment.subjectId,
      classroomId: input.classroomId,
      isActive: true,
    },
    select: { id: true },
  });
  if (!exactSubjectMatch) {
    return {
      success: false,
      error:
        "Anda tidak memiliki otorisasi mata pelajaran ini di kelas tersebut.",
    };
  }
  if (!studentInClass) {
    return {
      success: false,
      error: "Siswa tidak terdaftar pada kelas yang dipilih.",
    };
  }
  if (input.rawScore < 0 || input.rawScore > assignment.maxScore) {
    return {
      success: false,
      error: `Nilai harus antara 0 hingga ${assignment.maxScore}.`,
    };
  }

  await prisma.$transaction(async (tx) => {
    const submission = await tx.submission.upsert({
      where: {
        assignmentId_studentId: {
          assignmentId: input.assignmentId,
          studentId: input.studentId,
        },
      },
      create: {
        assignmentId: input.assignmentId,
        studentId: input.studentId,
        classroomId: input.classroomId,
        status: "GRADED",
        submittedAt: new Date(),
      },
      update: {
        status: "GRADED",
      },
    });

    const prevGrade = await tx.grade.findUnique({
      where: { submissionId: submission.id },
    });

    const penaltyMultiplier =
      submission.isLate && assignment.latePolicy === "ALLOW_WITH_PENALTY"
        ? Math.max(0, 1 - assignment.latePenaltyPercent / 100)
        : 1;
    const finalScore = Number((input.rawScore * penaltyMultiplier).toFixed(1));

    const saved = await tx.grade.upsert({
      where: { submissionId: submission.id },
      create: {
        submissionId: submission.id,
        assignmentId: assignment.id,
        assignmentTitle: assignment.title,
        assignmentType: assignment.assignmentType,
        assignmentMaxScore: assignment.maxScore,
        assignmentWeight: assignment.weight,
        studentId: input.studentId,
        subjectId: assignment.subjectId,
        semesterId: assignment.semesterId,
        gradedById: teacher.id,
        gradedByName: user.name,
        rawScore: input.rawScore,
        finalScore,
      },
      update: {
        gradedById: teacher.id,
        gradedByName: user.name,
        assignmentTitle: assignment.title,
        assignmentType: assignment.assignmentType,
        assignmentMaxScore: assignment.maxScore,
        assignmentWeight: assignment.weight,
        rawScore: input.rawScore,
        finalScore,
        gradedAt: new Date(),
      },
    });

    await tx.gradeHistory.create({
      data: {
        gradeId: saved.id,
        previousScore: prevGrade?.finalScore ?? null,
        newScore: finalScore,
        changedById: user.id,
        reason: input.reason || "Input langsung dari Buku Nilai Digital",
      },
    });
  });

  await logActivity({
    actorId: user.id,
    action: "GRADEBOOK_UPDATED",
    entityType: "Grade",
    summary: `Memperbarui nilai langsung dari Gradebook untuk tugas "${assignment.title}".`,
  });

  revalidatePath("/teacher/gradebook");
  revalidatePath("/teacher/submissions");
  revalidatePath("/student/grades");
  return { success: true };
}

// ==================== CLASS ANNOUNCEMENTS ====================

export async function createTeacherAnnouncementAction(input: {
  title: string;
  content: string;
  classroomId: string;
  priority: "NORMAL" | "IMPORTANT" | "URGENT";
}): Promise<ActionResult> {
  const { user, teacher } = await requireTeacher();

  const [teaches, isHomeroom] = await Promise.all([
    prisma.teacherAssignment.findFirst({
      where: {
        teacherId: teacher.id,
        classroomId: input.classroomId,
        isActive: true,
      },
    }),
    prisma.classroom.findFirst({
      where: {
        id: input.classroomId,
        homeroomTeacherId: teacher.id,
      },
    }),
  ]);
  if (!teaches && !isHomeroom) {
    return {
      success: false,
      error: "Anda hanya dapat mengirim catatan ke kelas yang Anda ajar.",
    };
  }

  // Anti-spam limit on teacher notifications/announcements (max 3 per 10 mins -> 4-minute cooldown)
  const rl = await consumePersistentRateLimit({
    key: `teacher-announce:${teacher.id}`,
    maxAttempts: 3,
    windowMs: 10 * 60_000,
    blockDurationMs: 4 * 60_000,
  });
  if (!rl.allowed) {
    return {
      success: false,
      error: `Terlalu sering mengirim pengumuman/notifikasi ke siswa. Tunggu ${formatRetryDuration(rl.retryAfterSeconds)} lagi.`,
    };
  }

  await prisma.$transaction(async (tx) => {
    const ann = await tx.announcement.create({
      data: {
        createdById: user.id,
        title: input.title.trim(),
        content: input.content.trim(),
        targetType: "CLASSROOM",
        targetClassroomId: input.classroomId,
        priority: input.priority,
        isPublished: true,
      },
    });

    const students = await tx.student.findMany({
      where: { classroomId: input.classroomId, status: "ACTIVE" },
      select: { userId: true },
    });
    if (students.length > 0) {
      await tx.notification.createMany({
        data: students.map((s) => ({
          userId: s.userId,
          type: "ANNOUNCEMENT",
          title: input.title.trim(),
          message: input.content.slice(0, 140),
          link: "/student/dashboard",
          dedupeKey: `ann:${ann.id}`,
        })),
        skipDuplicates: true,
      });
    }
  });

  revalidatePath("/teacher/announcements");
  revalidatePath("/student/dashboard");
  return { success: true };
}
