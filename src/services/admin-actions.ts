"use server";

import { revalidatePath } from "next/cache";
import { hashPassword } from "better-auth/crypto";
import { prisma } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/session";
import { logActivity } from "@/lib/audit";
import { nextClassroomName, nextGrade } from "@/lib/year-rollover";
import {
  getRealTimeAcademicPeriod,
  validateAcademicYearTimeWindow,
  validateSemesterActivationTime,
} from "@/lib/academic-calendar";
import {
  announcementSchema,
  classroomSchema,
  roomScheduleSchema,
  roomSchema,
  studentCreateSchema,
  subjectSchema,
} from "@/schemas";
import type {
  ClassHistoryStatus,
  StudentStatus,
  VerificationStatus,
} from "@/generated/prisma/client";

export interface ActionResult<T = unknown> {
  success: boolean;
  error?: string;
  data?: T;
}

// Password awal semua akun siswa baru (satuan maupun impor massal).
const DEFAULT_STUDENT_PASSWORD = "Student123!";

function generateUniqueTemporaryPassword(): string {
  return DEFAULT_STUDENT_PASSWORD;
}

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

// ==================== STUDENT MANAGEMENT ====================

export async function createStudentAccountAction(
  input: unknown
): Promise<ActionResult<{ id: string; tempPassword: string }>> {
  const { user: admin } = await requireSuperAdmin();
  const parsed = studentCreateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data siswa tidak valid",
    };
  }

  const d = parsed.data;
  const cleanNis = d.nis.trim();
  const cleanNisn = d.nisn?.trim() || null;
  const normalizedEmail = (
    d.email?.trim() || `${cleanNis.toLowerCase()}@nis.ams.local`
  ).toLowerCase();
  const requestedClassroomId = d.classroomId?.trim() || null;

  const [existingEmail, existingNis, existingNisn, currentYear, targetClassroom] =
    await Promise.all([
      prisma.user.findUnique({ where: { email: normalizedEmail } }),
      prisma.student.findUnique({ where: { nis: cleanNis } }),
      cleanNisn
        ? prisma.student.findFirst({ where: { nisn: cleanNisn } })
        : Promise.resolve(null),
      prisma.academicYear.findFirst({ where: { isCurrent: true } }),
      requestedClassroomId
        ? prisma.classroom.findUnique({
            where: { id: requestedClassroomId },
            select: { id: true, name: true, majorId: true, gradeLevelId: true },
          })
        : Promise.resolve(null),
    ]);

  if (existingEmail) {
    return { success: false, error: "Email sudah digunakan akun lain." };
  }
  if (existingNis) {
    return { success: false, error: `NIS ${cleanNis} sudah terdaftar pada siswa lain.` };
  }
  if (existingNisn) {
    return { success: false, error: `NISN ${cleanNisn} sudah terdaftar pada siswa lain.` };
  }
  if (requestedClassroomId && !targetClassroom) {
    return { success: false, error: "Kelas yang dipilih tidak ditemukan." };
  }

  const resolvedMajorId = targetClassroom?.majorId ?? d.majorId?.trim() ?? "";
  const resolvedGradeLevelId =
    targetClassroom?.gradeLevelId ?? d.gradeLevelId?.trim() ?? "";
  if (!resolvedMajorId || !resolvedGradeLevelId) {
    return {
      success: false,
      error: "Pilih kelas atau tentukan jurusan dan tingkat.",
    };
  }

  const tempPassword = generateUniqueTemporaryPassword();
  const hashed = await hashPassword(tempPassword);

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: d.name,
        email: normalizedEmail,
        emailVerified: true,
        role: "STUDENT",
        accountStatus: "ACTIVE",
        mustChangePassword: true,
      },
    });

    await tx.account.create({
      data: {
        userId: user.id,
        accountId: user.id,
        providerId: "credential",
        password: hashed,
      },
    });

    const student = await tx.student.create({
      data: {
        userId: user.id,
        nis: d.nis,
        nisn: d.nisn || null,
        nik: d.nik || null,
        majorId: resolvedMajorId,
        gradeLevelId: resolvedGradeLevelId,
        classroomId: targetClassroom?.id ?? null,
        cohortYear: d.cohortYear,
        status: "ACTIVE",
      },
    });

    if (currentYear) {
      await tx.studentClassHistory.create({
        data: {
          studentId: student.id,
          classroomId: targetClassroom?.id ?? null,
          academicYearId: currentYear.id,
          gradeLevelId: resolvedGradeLevelId,
          majorId: resolvedMajorId,
          status: "ACTIVE",
          isLatest: true,
        },
      });
    }

    return student;
  });

  await logActivity({
    actorId: admin.id,
    action: "STUDENT_CREATED",
    entityType: "Student",
    entityId: created.id,
    summary: `Membuat akun siswa baru ${d.name} (NIS: ${d.nis})${
      targetClassroom ? ` di kelas ${targetClassroom.name}` : ""
    }.`,
  });

  revalidatePath("/admin/students");
  revalidatePath("/admin/academics");
  if (targetClassroom) {
    revalidatePath(`/admin/academics/classrooms/${targetClassroom.id}`);
  }
  revalidatePath("/admin/dashboard");
  return { success: true, data: { id: created.id, tempPassword } };
}

export async function bulkImportStudentsAction(
  rows: {
    name: string;
    email?: string;
    nis: string;
    nisn?: string;
    majorCode?: string;
    gradeCode?: string;
    classroomName?: string;
    cohortYear?: number;
  }[],
  options?: { defaultClassroomId?: string | null }
): Promise<
  ActionResult<{
    created: { name: string; email: string; nis: string; tempPassword: string }[];
    skipped: { email: string; reason: string }[];
  }>
> {
  const { user: admin } = await requireSuperAdmin();

  if (!Array.isArray(rows) || rows.length === 0 || rows.length > 200) {
    return {
      success: false,
      error: "Masukkan antara 1 hingga 200 baris siswa per impor.",
    };
  }

  const [majors, gradeLevels, currentYear, classrooms, explicitDefaultClassroom] =
    await Promise.all([
      prisma.major.findMany(),
      prisma.gradeLevel.findMany(),
      prisma.academicYear.findFirst({ where: { isCurrent: true } }),
      prisma.classroom.findMany({
        where: { isActive: true, academicYear: { isCurrent: true } },
        select: { id: true, name: true, majorId: true, gradeLevelId: true },
      }),
      options?.defaultClassroomId
        ? prisma.classroom.findUnique({
            where: { id: options.defaultClassroomId },
            select: { id: true, name: true, majorId: true, gradeLevelId: true },
          })
        : Promise.resolve(null),
    ]);

  const majorMap = new Map(majors.map((m) => [m.code.toUpperCase(), m.id]));
  const gradeMap = new Map(gradeLevels.map((g) => [g.code.toUpperCase(), g.id]));
  const classByName = new Map(
    classrooms.map((c) => [c.name.toUpperCase(), c])
  );
  const classById = new Map(classrooms.map((c) => [c.id, c]));
  const defaultClassroom = explicitDefaultClassroom
    ?? (options?.defaultClassroomId
      ? classById.get(options.defaultClassroomId) ?? null
      : null);

  const created: {
    name: string;
    email: string;
    nis: string;
    tempPassword: string;
  }[] = [];
  const skipped: { email: string; reason: string }[] = [];
  const touchedClassroomIds = new Set<string>();
  const batchNis = new Set<string>();
  const batchNisn = new Set<string>();
  const batchEmails = new Set<string>();

  for (const row of rows) {
    const nis = row.nis?.trim();
    const nisn = row.nisn?.trim() || null;
    const email = (
      row.email?.trim() || (nis ? `${nis.toLowerCase()}@nis.ams.local` : "")
    ).toLowerCase();
    const rowClassroom =
      defaultClassroom ??
      (row.classroomName
        ? classByName.get(row.classroomName.trim().toUpperCase()) ?? null
        : null);

    const majorId =
      rowClassroom?.majorId ??
      (row.majorCode ? majorMap.get(row.majorCode.trim().toUpperCase()) : undefined);
    const gradeLevelId =
      rowClassroom?.gradeLevelId ??
      (row.gradeCode ? gradeMap.get(row.gradeCode.trim().toUpperCase()) : undefined);

    if (!row.name?.trim() || !email || !nis || !majorId || !gradeLevelId) {
      skipped.push({
        email: email || row.name || "Unknown",
        reason: "Data wajib atau kelas/jurusan/tingkat tidak valid",
      });
      continue;
    }

    if (
      batchEmails.has(email) ||
      batchNis.has(nis) ||
      (nisn && batchNisn.has(nisn))
    ) {
      skipped.push({
        email: `${row.name} (NIS ${nis})`,
        reason: "Duplikat NIS, NISN, atau email di dalam daftar impor",
      });
      continue;
    }

    const [dup, dupNis, dupNisn] = await Promise.all([
      prisma.user.findUnique({ where: { email } }),
      prisma.student.findUnique({ where: { nis } }),
      nisn
        ? prisma.student.findFirst({ where: { nisn } })
        : Promise.resolve(null),
    ]);
    if (dup || dupNis || dupNisn) {
      skipped.push({
        email: `${row.name} (NIS ${nis})`,
        reason: "Email, NIS, atau NISN sudah terdaftar pada siswa lain",
      });
      continue;
    }

    batchEmails.add(email);
    batchNis.add(nis);
    if (nisn) batchNisn.add(nisn);

    const classroomId = rowClassroom?.id ?? null;
    if (classroomId) touchedClassroomIds.add(classroomId);

    const tempPassword = generateUniqueTemporaryPassword();
    const hashed = await hashPassword(tempPassword);

    await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: row.name.trim(),
          email,
          emailVerified: true,
          role: "STUDENT",
          accountStatus: "ACTIVE",
          mustChangePassword: true,
        },
      });
      await tx.account.create({
        data: {
          userId: user.id,
          accountId: user.id,
          providerId: "credential",
          password: hashed,
        },
      });
      const student = await tx.student.create({
        data: {
          userId: user.id,
          nis,
          nisn: row.nisn?.trim() || null,
          majorId,
          gradeLevelId,
          classroomId,
          cohortYear: Number(row.cohortYear) || new Date().getFullYear(),
          status: "ACTIVE",
        },
      });
      if (currentYear) {
        await tx.studentClassHistory.create({
          data: {
            studentId: student.id,
            classroomId,
            academicYearId: currentYear.id,
            gradeLevelId,
            majorId,
            status: "ACTIVE",
            isLatest: true,
          },
        });
      }
    });

    created.push({ name: row.name.trim(), email, nis, tempPassword });
  }

  await logActivity({
    actorId: admin.id,
    action: "STUDENTS_BULK_IMPORTED",
    entityType: "Student",
    summary: `Impor massal siswa: ${created.length} berhasil, ${skipped.length} dilewati.`,
  });

  revalidatePath("/admin/students");
  revalidatePath("/admin/academics");
  for (const cId of touchedClassroomIds) {
    revalidatePath(`/admin/academics/classrooms/${cId}`);
  }
  revalidatePath("/admin/dashboard");
  return { success: true, data: { created, skipped } };
}

export async function updateStudentByAdminAction(
  studentId: string,
  input: {
    name: string;
    nis: string;
    nisn?: string;
    nik?: string;
    majorId?: string;
    gradeLevelId?: string;
    classroomId?: string | null;
    status: StudentStatus;
    counselingNotes?: string;
  }
): Promise<ActionResult> {
  const { user: admin } = await requireSuperAdmin();
  const requestedClassroomId = input.classroomId?.trim() || null;

  const cleanNis = input.nis.trim();
  const cleanNisn = input.nisn?.trim() || null;

  const [student, dupNis, dupNisn, targetClassroom, currentYear] =
    await Promise.all([
      prisma.student.findUnique({
        where: { id: studentId },
        include: { user: true },
      }),
      prisma.student.findFirst({
        where: { id: { not: studentId }, nis: cleanNis },
        select: { id: true },
      }),
      cleanNisn
        ? prisma.student.findFirst({
            where: { id: { not: studentId }, nisn: cleanNisn },
            select: { id: true },
          })
        : Promise.resolve(null),
      requestedClassroomId
        ? prisma.classroom.findUnique({
            where: { id: requestedClassroomId },
            select: { id: true, majorId: true, gradeLevelId: true },
          })
        : Promise.resolve(null),
      prisma.academicYear.findFirst({ where: { isCurrent: true } }),
    ]);
  if (!student) return { success: false, error: "Siswa tidak ditemukan" };
  if (dupNis) {
    return {
      success: false,
      error: `NIS ${cleanNis} sudah terdaftar pada siswa lain.`,
    };
  }
  if (dupNisn) {
    return {
      success: false,
      error: `NISN ${cleanNisn} sudah terdaftar pada siswa lain.`,
    };
  }
  if (requestedClassroomId && !targetClassroom) {
    return { success: false, error: "Kelas yang dipilih tidak ditemukan" };
  }

  const resolvedMajorId =
    targetClassroom?.majorId ?? input.majorId ?? student.majorId;
  const resolvedGradeLevelId =
    targetClassroom?.gradeLevelId ?? input.gradeLevelId ?? student.gradeLevelId;
  const resolvedClassroomId = targetClassroom?.id ?? null;

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: student.userId },
      data: {
        name: input.name.trim(),
        accountStatus: input.status === "ACTIVE" ? "ACTIVE" : "INACTIVE",
      },
    });

    await tx.student.update({
      where: { id: studentId },
      data: {
        nis: input.nis.trim(),
        nisn: input.nisn?.trim() || null,
        nik: input.nik?.trim() || null,
        majorId: resolvedMajorId,
        gradeLevelId: resolvedGradeLevelId,
        classroomId: resolvedClassroomId,
        status: input.status,
        counselingNotes: input.counselingNotes?.trim() || null,
      },
    });

    if (
      currentYear &&
      (student.classroomId !== resolvedClassroomId ||
        student.majorId !== resolvedMajorId)
    ) {
      await tx.studentClassHistory.updateMany({
        where: { studentId, isLatest: true },
        data: { isLatest: false },
      });
      await tx.studentClassHistory.create({
        data: {
          studentId,
          classroomId: resolvedClassroomId,
          academicYearId: currentYear.id,
          gradeLevelId: resolvedGradeLevelId,
          majorId: resolvedMajorId,
          status:
            student.majorId !== resolvedMajorId
              ? "TRANSFERRED_MAJOR"
              : "TRANSFERRED_CLASS",
          isLatest: true,
          notes: "Perubahan kelas/jurusan oleh Super Admin",
        },
      });
    }
  });

  await logActivity({
    actorId: admin.id,
    action: "STUDENT_UPDATED",
    entityType: "Student",
    entityId: studentId,
    summary: `Memperbarui data siswa ${input.name} (NIS: ${input.nis}).`,
  });

  revalidatePath("/admin/students");
  revalidatePath(`/admin/students/${studentId}`);
  revalidatePath("/admin/academics");
  if (student.classroomId) {
    revalidatePath(`/admin/academics/classrooms/${student.classroomId}`);
  }
  if (resolvedClassroomId) {
    revalidatePath(`/admin/academics/classrooms/${resolvedClassroomId}`);
  }
  return { success: true };
}

export async function assignStudentClassroomAction(input: {
  studentId: string;
  classroomId: string | null;
}): Promise<ActionResult> {
  const { user: admin } = await requireSuperAdmin();
  const [student, targetClassroom, currentYear] = await Promise.all([
    prisma.student.findUnique({
      where: { id: input.studentId },
      include: { user: { select: { name: true } } },
    }),
    input.classroomId
      ? prisma.classroom.findUnique({
          where: { id: input.classroomId },
          select: { id: true, name: true, majorId: true, gradeLevelId: true },
        })
      : Promise.resolve(null),
    prisma.academicYear.findFirst({ where: { isCurrent: true } }),
  ]);

  if (!student) return { success: false, error: "Siswa tidak ditemukan." };
  if (input.classroomId && !targetClassroom) {
    return { success: false, error: "Kelas tidak ditemukan." };
  }

  const nextMajorId = targetClassroom?.majorId ?? student.majorId;
  const nextGradeLevelId = targetClassroom?.gradeLevelId ?? student.gradeLevelId;
  const nextClassroomId = targetClassroom?.id ?? null;

  await prisma.$transaction(async (tx) => {
    await tx.student.update({
      where: { id: student.id },
      data: {
        classroomId: nextClassroomId,
        majorId: nextMajorId,
        gradeLevelId: nextGradeLevelId,
      },
    });
    if (currentYear && student.classroomId !== nextClassroomId) {
      await tx.studentClassHistory.updateMany({
        where: { studentId: student.id, isLatest: true },
        data: { isLatest: false },
      });
      await tx.studentClassHistory.create({
        data: {
          studentId: student.id,
          classroomId: nextClassroomId,
          academicYearId: currentYear.id,
          gradeLevelId: nextGradeLevelId,
          majorId: nextMajorId,
          status:
            student.majorId !== nextMajorId
              ? "TRANSFERRED_MAJOR"
              : "TRANSFERRED_CLASS",
          isLatest: true,
          notes: targetClassroom
            ? `Penempatan ke kelas ${targetClassroom.name}`
            : "Dikeluarkan dari kelas",
        },
      });
    }
  });

  await logActivity({
    actorId: admin.id,
    action: "STUDENT_CLASSROOM_UPDATED",
    entityType: "Student",
    entityId: student.id,
    summary: targetClassroom
      ? `Menempatkan ${student.user.name} ke kelas ${targetClassroom.name}.`
      : `Mengeluarkan ${student.user.name} dari kelasnya.`,
  });

  revalidatePath("/admin/students");
  revalidatePath(`/admin/students/${student.id}`);
  revalidatePath("/admin/academics");
  if (student.classroomId) {
    revalidatePath(`/admin/academics/classrooms/${student.classroomId}`);
  }
  if (nextClassroomId) {
    revalidatePath(`/admin/academics/classrooms/${nextClassroomId}`);
  }
  return { success: true };
}

export async function resetUserTempPasswordAction(
  userId: string
): Promise<ActionResult<{ tempPassword: string }>> {
  const { user: admin } = await requireSuperAdmin();
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target || target.role === "SUPER_ADMIN") {
    return { success: false, error: "Target akun tidak valid" };
  }

  const tempPassword =
    target.role === "TEACHER" ? "Teacher123!" : "Student123!";
  const hashed = await hashPassword(tempPassword);

  await prisma.$transaction(async (tx) => {
    await tx.account.updateMany({
      where: { userId, providerId: "credential" },
      data: { password: hashed },
    });
    await tx.user.update({
      where: { id: userId },
      data: { mustChangePassword: false },
    });
    await tx.session.deleteMany({ where: { userId } });
  });

  await logActivity({
    actorId: admin.id,
    action: "PASSWORD_RESET_BY_ADMIN",
    entityType: "User",
    entityId: userId,
    summary: `Reset password standar (${tempPassword}) untuk ${target.name}.`,
  });

  return { success: true, data: { tempPassword } };
}

export async function toggleUserAccountStatusAction(
  userId: string,
  active: boolean
): Promise<ActionResult> {
  const { user: admin } = await requireSuperAdmin();
  if (userId === admin.id) {
    return { success: false, error: "Tidak dapat menonaktifkan akun sendiri." };
  }

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target || target.role === "SUPER_ADMIN") {
    return { success: false, error: "Tidak dapat mengubah akun ini." };
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { accountStatus: active ? "ACTIVE" : "INACTIVE" },
    });
    if (target.role === "STUDENT") {
      await tx.student.updateMany({
        where: { userId },
        data: { status: active ? "ACTIVE" : "INACTIVE" },
      });
    }
    if (!active) {
      await tx.session.deleteMany({ where: { userId } });
    }
  });

  await logActivity({
    actorId: admin.id,
    action: active ? "ACCOUNT_ACTIVATED" : "ACCOUNT_DEACTIVATED",
    entityType: "User",
    entityId: userId,
    summary: `${active ? "Mengaktifkan" : "Menonaktifkan"} akun ${target.name}.`,
  });

  revalidatePath("/admin/students");
  revalidatePath("/admin/teachers");
  revalidatePath("/admin/dashboard");
  return { success: true };
}

type DeletableUser = {
  id: string;
  name: string;
  role: string;
  teacherProfile: { id: string } | null;
};

/** Hapus permanen satu akun beserta data terkait (nilai siswa dari guru dipertahankan). */
async function hardDeleteUser(target: DeletableUser): Promise<void> {
  const userId = target.id;
  await prisma.$transaction(
    async (tx) => {
      if (target.role === "TEACHER" && target.teacherProfile) {
        const teacherId = target.teacherProfile.id;
  
        // 1. Detach & preserve snapshot metadata for ALL student grades given by this teacher
        const gradesToPreserve = await tx.grade.findMany({
          where: {
            OR: [
              { gradedById: teacherId },
              { assignment: { teacherId } },
            ],
          },
          include: {
            assignment: {
              select: {
                title: true,
                assignmentType: true,
                maxScore: true,
                weight: true,
              },
            },
          },
        });
  
        for (const grade of gradesToPreserve) {
          await tx.grade.update({
            where: { id: grade.id },
            data: {
              assignmentTitle:
                grade.assignment?.title ?? grade.assignmentTitle ?? "Tugas Guru",
              assignmentType:
                grade.assignment?.assignmentType ?? grade.assignmentType ?? "HOMEWORK",
              assignmentMaxScore:
                grade.assignment?.maxScore ?? grade.assignmentMaxScore ?? 100,
              assignmentWeight:
                grade.assignment?.weight ?? grade.assignmentWeight ?? 1.0,
              gradedByName: target.name,
              submissionId: null,
              assignmentId: null,
              gradedById: null,
            },
          });
        }
  
        // 2. Delete all other data belonging to the deleted teacher
        await tx.classroom.updateMany({
          where: { homeroomTeacherId: teacherId },
          data: { homeroomTeacherId: null },
        });
        await tx.roomSchedule.deleteMany({ where: { teacherId } });
        await tx.teacherAssignment.deleteMany({ where: { teacherId } });
        await tx.assignment.deleteMany({ where: { teacherId } });
        await tx.announcement.deleteMany({ where: { createdById: userId } });
        await tx.roomSchedule.updateMany({
          where: { createdById: userId },
          data: { createdById: null },
        });
        await tx.roomScheduleHistory.updateMany({
          where: { changedById: userId },
          data: { changedById: null },
        });
        await tx.gradeHistory.updateMany({
          where: { changedById: userId },
          data: { changedById: null },
        });
        await tx.teacherRegistration.deleteMany({ where: { userId } });
        await tx.teacher.delete({ where: { id: teacherId } });
      }
  
      // Delete the user account (cascades sessions, accounts, notifications, reports, and student profile/submissions/grades if student)
      await tx.gradeHistory.updateMany({
        where: { changedById: userId },
        data: { changedById: null },
      });
      await tx.roomSchedule.updateMany({
        where: { createdById: userId },
        data: { createdById: null },
      });
      await tx.roomScheduleHistory.updateMany({
        where: { changedById: userId },
        data: { changedById: null },
      });
      await tx.user.delete({ where: { id: userId } });
    },
    { timeout: 30_000 }
  );
}

export async function softDeleteUserAction(userId: string): Promise<ActionResult> {
  const { user: admin } = await requireSuperAdmin();
  if (userId === admin.id) {
    return { success: false, error: "Tidak dapat menghapus akun sendiri." };
  }

  const target = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      teacherProfile: { select: { id: true } },
    },
  });
  if (!target || target.role === "SUPER_ADMIN") {
    return { success: false, error: "Akun tidak dapat dihapus." };
  }

  await hardDeleteUser(target);

  await logActivity({
    actorId: admin.id,
    action: "ACCOUNT_DELETED",
    entityType: "User",
    entityId: userId,
    summary: `Menghapus permanen akun ${target.name} beserta seluruh data terkait (nilai siswa tetap dipertahankan).`,
  });

  revalidatePath("/admin/students");
  revalidatePath("/admin/teachers");
  revalidatePath("/admin/academics");
  revalidatePath("/student/grades");
  revalidatePath("/student/dashboard");
  return { success: true };
}


const BULK_LIMIT = 500;

/** Hapus permanen banyak akun (siswa/guru) sekaligus. */
export async function bulkDeleteUsersAction(
  userIds: string[]
): Promise<ActionResult<{ deleted: number; skipped: number }>> {
  const { user: admin } = await requireSuperAdmin();
  const ids = Array.from(new Set(userIds)).filter((id) => id && id !== admin.id);
  if (ids.length === 0) {
    return { success: false, error: "Tidak ada akun yang dipilih." };
  }
  if (ids.length > BULK_LIMIT) {
    return {
      success: false,
      error: `Maksimal ${BULK_LIMIT} akun per proses.`,
    };
  }

  const targets = await prisma.user.findMany({
    where: { id: { in: ids }, role: { not: "SUPER_ADMIN" } },
    select: {
      id: true,
      name: true,
      role: true,
      teacherProfile: { select: { id: true } },
    },
  });

  let deleted = 0;
  for (const t of targets) {
    try {
      await hardDeleteUser(t);
      deleted++;
    } catch {
      // lanjut ke akun berikutnya; yang gagal dihitung sebagai dilewati
    }
  }

  await logActivity({
    actorId: admin.id,
    action: "ACCOUNT_BULK_DELETED",
    entityType: "User",
    summary: `Menghapus permanen ${deleted} akun sekaligus.`,
  });

  revalidatePath("/admin/students");
  revalidatePath("/admin/teachers");
  revalidatePath("/admin/academics");
  revalidatePath("/admin/academics/classrooms/[id]", "page");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/scheduling");
  revalidatePath("/student/grades");
  revalidatePath("/student/dashboard");
  return {
    success: deleted > 0,
    error: deleted === 0 ? "Tidak ada akun yang berhasil dihapus." : undefined,
    data: { deleted, skipped: ids.length - deleted },
  };
}

/** Keluarkan banyak siswa dari kelas sekaligus (akun tetap ada). */
export async function bulkRemoveStudentsFromClassroomAction(
  studentIds: string[]
): Promise<ActionResult<{ removed: number }>> {
  const { user: admin } = await requireSuperAdmin();
  const ids = Array.from(new Set(studentIds));
  if (ids.length === 0) {
    return { success: false, error: "Tidak ada siswa yang dipilih." };
  }
  if (ids.length > BULK_LIMIT) {
    return { success: false, error: `Maksimal ${BULK_LIMIT} siswa per proses.` };
  }

  const [students, currentYear] = await Promise.all([
    prisma.student.findMany({
      where: { id: { in: ids }, classroomId: { not: null } },
      select: { id: true, majorId: true, gradeLevelId: true, classroomId: true },
    }),
    prisma.academicYear.findFirst({ where: { isCurrent: true } }),
  ]);
  if (students.length === 0) {
    return { success: false, error: "Siswa yang dipilih sudah tidak punya kelas." };
  }

  const classroomIds = Array.from(
    new Set(students.map((s) => s.classroomId!).filter(Boolean))
  );
  const foundIds = students.map((s) => s.id);

  await prisma.$transaction(async (tx) => {
    await tx.student.updateMany({
      where: { id: { in: foundIds } },
      data: { classroomId: null },
    });
    if (currentYear) {
      await tx.studentClassHistory.updateMany({
        where: { studentId: { in: foundIds }, isLatest: true },
        data: { isLatest: false },
      });
      await tx.studentClassHistory.createMany({
        data: students.map((s) => ({
          studentId: s.id,
          classroomId: null,
          academicYearId: currentYear.id,
          gradeLevelId: s.gradeLevelId,
          majorId: s.majorId,
          status: "TRANSFERRED_CLASS" as const,
          isLatest: true,
          notes: "Dikeluarkan dari kelas",
        })),
      });
    }
  });

  await logActivity({
    actorId: admin.id,
    action: "STUDENT_BULK_REMOVED_FROM_CLASSROOM",
    entityType: "Student",
    summary: `Mengeluarkan ${students.length} siswa dari kelas sekaligus.`,
  });

  revalidatePath("/admin/students");
  revalidatePath("/admin/academics");
  for (const id of classroomIds) {
    revalidatePath(`/admin/academics/classrooms/${id}`);
  }
  return { success: true, data: { removed: students.length } };
}

// ==================== TEACHER MANAGEMENT ====================

export async function reviewTeacherRegistrationAction(
  registrationId: string,
  decision: "APPROVED" | "REJECTED",
  rejectionReason?: string
): Promise<ActionResult> {
  const { user: admin } = await requireSuperAdmin();
  const reg = await prisma.teacherRegistration.findUnique({
    where: { id: registrationId },
    include: { user: true },
  });
  if (!reg) return { success: false, error: "Pendaftaran tidak ditemukan" };

  if (decision === "REJECTED" && !rejectionReason?.trim()) {
    return {
      success: false,
      error: "Mohon berikan alasan penolakan pendaftaran.",
    };
  }

  if (decision === "APPROVED" && reg.nipOrNuptk?.trim()) {
    const cleanNip = reg.nipOrNuptk.trim();
    const dupTeacher = await prisma.teacher.findFirst({
      where: {
        userId: { not: reg.userId },
        OR: [{ nip: cleanNip }, { nuptk: cleanNip }],
      },
      select: { id: true },
    });
    if (dupTeacher) {
      return {
        success: false,
        error: `NIP/NUPTK ${cleanNip} sudah digunakan oleh guru lain.`,
      };
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.teacherRegistration.update({
      where: { id: registrationId },
      data: {
        status: decision === "APPROVED" ? "VERIFIED" : "REJECTED",
        rejectionReason:
          decision === "REJECTED" ? rejectionReason?.trim() : null,
        reviewedById: admin.id,
        reviewedAt: new Date(),
      },
    });

    await tx.user.update({
      where: { id: reg.userId },
      data: {
        accountStatus: decision === "APPROVED" ? "ACTIVE" : "REJECTED",
      },
    });

    if (decision === "APPROVED") {
      const cleanNip = reg.nipOrNuptk?.trim() || null;
      await tx.teacher.upsert({
        where: { userId: reg.userId },
        update: {},
        create: {
          userId: reg.userId,
          nip: cleanNip,
          phone: reg.phone || null,
          lastEducation: reg.lastEducation,
          specialtySubjects: reg.requestedSubjects,
        },
      });
    }
  });

  await logActivity({
    actorId: admin.id,
    action:
      decision === "APPROVED"
        ? "TEACHER_REGISTRATION_APPROVED"
        : "TEACHER_REGISTRATION_REJECTED",
    entityType: "TeacherRegistration",
    entityId: registrationId,
    summary: `${decision === "APPROVED" ? "Menyetujui" : "Menolak"} pendaftaran guru ${reg.user.name}.`,
  });

  revalidatePath("/admin/teachers");
  revalidatePath("/admin/dashboard");
  return { success: true };
}

export async function assignTeacherClassSubjectAction(input: {
  teacherId: string;
  subjectId: string;
  classroomId: string;
  academicYearId: string;
}): Promise<ActionResult> {
  const { user: admin } = await requireSuperAdmin();
  try {
    const rec = await prisma.teacherAssignment.create({
      data: input,
      include: {
        teacher: { include: { user: { select: { name: true } } } },
        subject: { select: { name: true } },
        classroom: { select: { name: true } },
      },
    });

    await logActivity({
      actorId: admin.id,
      action: "TEACHER_ASSIGNED",
      entityType: "TeacherAssignment",
      entityId: rec.id,
      summary: `Menugaskan ${rec.teacher.user.name} mengajar ${rec.subject.name} di ${rec.classroom.name}.`,
    });

    revalidatePath("/admin/teachers");
    revalidatePath(`/admin/teachers/${input.teacherId}`);
    return { success: true };
  } catch {
    return {
      success: false,
      error: "Penugasan guru, mata pelajaran, dan kelas ini sudah ada.",
    };
  }
}

/**
 * Atur guru pengajar satu kelas sekaligus (satu guru per mapel).
 * Hanya mapel yang diubah yang disentuh. Opsional diterapkan juga ke kelas paralel.
 */
export async function saveClassTeachingAction(input: {
  classroomId: string;
  rows: { subjectId: string; teacherId: string | null }[];
  alsoApplyToClassroomIds?: string[];
}): Promise<ActionResult<{ changed: number; classes: number }>> {
  const { user: admin } = await requireSuperAdmin();
  if (input.rows.length === 0) {
    return { success: false, error: "Tidak ada perubahan untuk disimpan." };
  }

  const targetIds = Array.from(
    new Set([input.classroomId, ...(input.alsoApplyToClassroomIds ?? [])])
  );
  const classrooms = await prisma.classroom.findMany({
    where: { id: { in: targetIds } },
    select: { id: true, name: true, academicYearId: true },
  });
  if (!classrooms.some((c) => c.id === input.classroomId)) {
    return { success: false, error: "Kelas tidak ditemukan." };
  }

  const teacherIds = Array.from(
    new Set(input.rows.map((r) => r.teacherId).filter((x): x is string => !!x))
  );
  const validTeachers = new Set(
    (
      await prisma.teacher.findMany({
        where: { id: { in: teacherIds } },
        select: { id: true },
      })
    ).map((t) => t.id)
  );
  if (teacherIds.some((id) => !validTeachers.has(id))) {
    return { success: false, error: "Ada guru yang tidak ditemukan." };
  }

  const subjectIds = input.rows.map((r) => r.subjectId);
  await prisma.$transaction(async (tx) => {
    for (const c of classrooms) {
      await tx.teacherAssignment.deleteMany({
        where: { classroomId: c.id, subjectId: { in: subjectIds } },
      });
      const toCreate = input.rows.filter((r) => r.teacherId);
      if (toCreate.length > 0) {
        await tx.teacherAssignment.createMany({
          data: toCreate.map((r) => ({
            teacherId: r.teacherId!,
            subjectId: r.subjectId,
            classroomId: c.id,
            academicYearId: c.academicYearId,
          })),
          skipDuplicates: true,
        });
      }
    }
  });

  await logActivity({
    actorId: admin.id,
    action: "CLASS_TEACHING_SAVED",
    entityType: "Classroom",
    entityId: input.classroomId,
    summary: `Mengatur ${input.rows.length} guru mapel untuk ${classrooms
      .map((c) => c.name)
      .join(", ")}.`,
  });

  for (const c of classrooms) revalidatePath(`/admin/academics/classrooms/${c.id}`);
  revalidatePath("/admin/teachers");
  revalidatePath("/admin/scheduling");
  revalidatePath("/teacher/classes");
  revalidatePath("/teacher/dashboard");
  revalidatePath("/teacher/assignments/create");
  return {
    success: true,
    data: { changed: input.rows.length, classes: classrooms.length },
  };
}

export async function removeTeacherAssignmentAction(
  assignmentId: string
): Promise<ActionResult> {
  const { user: admin } = await requireSuperAdmin();
  const removed = await prisma.teacherAssignment.delete({
    where: { id: assignmentId },
  });
  await logActivity({
    actorId: admin.id,
    action: "TEACHER_ASSIGNMENT_REMOVED",
    entityType: "TeacherAssignment",
    entityId: assignmentId,
    summary: `Menghapus penugasan mengajar guru (${assignmentId}).`,
  });
  revalidatePath("/admin/teachers");
  revalidatePath(`/admin/teachers/${removed.teacherId}`);
  revalidatePath("/teacher/classes");
  revalidatePath("/teacher/dashboard");
  return { success: true };
}

export async function assignTeacherMultiClassAction(input: {
  teacherId: string;
  subjectId: string;
  classroomIds: string[];
  academicYearId: string;
}): Promise<ActionResult<{ createdCount: number }>> {
  const { user: admin } = await requireSuperAdmin();
  const uniqueClassroomIds = Array.from(new Set(input.classroomIds)).filter(
    Boolean
  );
  if (!input.subjectId || uniqueClassroomIds.length === 0) {
    return {
      success: false,
      error: "Pilih mata pelajaran dan minimal satu kelas.",
    };
  }

  const [teacher, subject, classrooms] = await Promise.all([
    prisma.teacher.findUnique({
      where: { id: input.teacherId },
      include: { user: { select: { name: true } } },
    }),
    prisma.subject.findUnique({
      where: { id: input.subjectId },
      select: { id: true, name: true },
    }),
    prisma.classroom.findMany({
      where: { id: { in: uniqueClassroomIds } },
      select: { id: true, name: true },
    }),
  ]);

  if (!teacher || !subject || classrooms.length === 0) {
    return {
      success: false,
      error: "Guru, mata pelajaran, atau kelas tidak ditemukan.",
    };
  }

  const result = await prisma.teacherAssignment.createMany({
    data: classrooms.map((c) => ({
      teacherId: input.teacherId,
      subjectId: input.subjectId,
      classroomId: c.id,
      academicYearId: input.academicYearId,
    })),
    skipDuplicates: true,
  });

  if (result.count === 0) {
    return {
      success: false,
      error:
        "Guru sudah ditugaskan untuk mata pelajaran ini di seluruh kelas yang dipilih.",
    };
  }

  await logActivity({
    actorId: admin.id,
    action: "TEACHER_ASSIGNED",
    entityType: "Teacher",
    entityId: input.teacherId,
    summary: `Menugaskan ${teacher.user.name} mengajar ${subject.name} di ${result.count} kelas baru (${classrooms.map((c) => c.name).join(", ")}).`,
  });

  revalidatePath("/admin/teachers");
  revalidatePath(`/admin/teachers/${input.teacherId}`);
  revalidatePath("/teacher/classes");
  revalidatePath("/teacher/dashboard");
  return { success: true, data: { createdCount: result.count } };
}

export async function assignHomeroomClassroomAction(input: {
  teacherId: string;
  classroomId: string;
}): Promise<ActionResult> {
  const { user: admin } = await requireSuperAdmin();
  if (!input.classroomId) {
    return { success: false, error: "Pilih kelas terlebih dahulu." };
  }

  const [teacher, classroom] = await Promise.all([
    prisma.teacher.findUnique({
      where: { id: input.teacherId },
      include: {
        user: { select: { name: true } },
        homeroomClasses: {
          select: { id: true, name: true, academicYearId: true },
        },
      },
    }),
    prisma.classroom.findUnique({
      where: { id: input.classroomId },
      select: {
        id: true,
        name: true,
        academicYearId: true,
        homeroomTeacherId: true,
        homeroomTeacher: { select: { user: { select: { name: true } } } },
      },
    }),
  ]);

  if (!teacher || !classroom) {
    return { success: false, error: "Guru atau kelas tidak ditemukan." };
  }

  if (classroom.homeroomTeacherId === input.teacherId) {
    return {
      success: false,
      error: `${teacher.user.name} sudah menjadi Wali Kelas ${classroom.name}.`,
    };
  }

  const takenMessage = (who: string) =>
    `Kelas ${classroom.name} sudah memiliki Wali Kelas (${who}) dan tidak dapat ditimpa. Lepas Wali Kelas tersebut lebih dulu jika memang ingin diganti.`;

  if (classroom.homeroomTeacherId !== null) {
    return {
      success: false,
      error: takenMessage(classroom.homeroomTeacher?.user.name ?? "guru lain"),
    };
  }

  // 1 guru = 1 kelas wali per tahun ajaran; kelas wali lama (tahun yang sama) dipindahkan
  const prevHomeroom =
    teacher.homeroomClasses.find(
      (c) => c.academicYearId === classroom.academicYearId
    ) ?? null;

  try {
    await prisma.$transaction(async (tx) => {
      // Klaim atomik: hanya berhasil jika kelas MASIH kosong saat ini.
      // Mencegah dua admin menetapkan wali berbeda pada kelas yang sama bersamaan.
      const claimed = await tx.classroom.updateMany({
        where: { id: classroom.id, homeroomTeacherId: null },
        data: { homeroomTeacherId: input.teacherId },
      });
      if (claimed.count === 0) throw new Error("HOMEROOM_TAKEN");

      if (prevHomeroom) {
        await tx.classroom.updateMany({
          where: { id: prevHomeroom.id, homeroomTeacherId: input.teacherId },
          data: { homeroomTeacherId: null },
        });
      }
    });
  } catch (err) {
    if (err instanceof Error && err.message === "HOMEROOM_TAKEN") {
      const latest = await prisma.classroom.findUnique({
        where: { id: classroom.id },
        select: {
          homeroomTeacher: { select: { user: { select: { name: true } } } },
        },
      });
      return {
        success: false,
        error: takenMessage(latest?.homeroomTeacher?.user.name ?? "guru lain"),
      };
    }
    throw err;
  }

  await logActivity({
    actorId: admin.id,
    action: "HOMEROOM_TEACHER_ASSIGNED",
    entityType: "Classroom",
    entityId: classroom.id,
    summary: prevHomeroom
      ? `Memindahkan Wali Kelas ${teacher.user.name} dari ${prevHomeroom.name} ke ${classroom.name}.`
      : `Menetapkan ${teacher.user.name} sebagai Wali Kelas ${classroom.name}.`,
  });

  revalidateHomeroomPages(input.teacherId);
  return { success: true };
}

function revalidateHomeroomPages(teacherId: string) {
  revalidatePath("/admin/teachers");
  revalidatePath(`/admin/teachers/${teacherId}`);
  revalidatePath("/admin/academics");
  revalidatePath("/admin/academics/classrooms/[id]", "page");
  revalidatePath("/teacher/profile");
  revalidatePath("/teacher/classes");
  revalidatePath("/teacher/dashboard");
  revalidatePath("/student/profile");
  revalidatePath("/student/dashboard");
}

export async function removeHomeroomClassroomAction(input: {
  teacherId: string;
  classroomId: string;
}): Promise<ActionResult> {
  const { user: admin } = await requireSuperAdmin();
  const classroom = await prisma.classroom.findUnique({
    where: { id: input.classroomId },
    select: {
      id: true,
      name: true,
      homeroomTeacherId: true,
      homeroomTeacher: { select: { user: { select: { name: true } } } },
    },
  });
  if (!classroom) {
    return { success: false, error: "Kelas tidak ditemukan." };
  }
  if (classroom.homeroomTeacherId !== input.teacherId) {
    return {
      success: false,
      error: `Guru ini bukan Wali Kelas ${classroom.name}${
        classroom.homeroomTeacher
          ? ` (Wali Kelas saat ini: ${classroom.homeroomTeacher.user.name})`
          : ""
      }.`,
    };
  }

  await prisma.classroom.updateMany({
    where: { id: classroom.id, homeroomTeacherId: input.teacherId },
    data: { homeroomTeacherId: null },
  });

  await logActivity({
    actorId: admin.id,
    action: "HOMEROOM_TEACHER_REMOVED",
    entityType: "Classroom",
    entityId: classroom.id,
    summary: `Melepas penugasan Wali Kelas untuk ${classroom.name}.`,
  });

  revalidateHomeroomPages(input.teacherId);
  return { success: true };
}

// ==================== CLASSROOMS & SUBJECTS ====================

export async function createClassroomAction(input: unknown): Promise<ActionResult> {
  const { user: admin } = await requireSuperAdmin();
  const parsed = classroomSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data kelas tidak valid",
    };
  }

  if (parsed.data.homeroomTeacherId) {
    const existingHomeroom = await prisma.classroom.findFirst({
      where: { homeroomTeacherId: parsed.data.homeroomTeacherId },
      select: { name: true },
    });
    if (existingHomeroom) {
      return {
        success: false,
        error: `Guru yang dipilih sudah menjadi Wali Kelas ${existingHomeroom.name} (maksimal 1 kelas per guru).`,
      };
    }
  }

  try {
    const created = await prisma.classroom.create({
      data: {
        ...parsed.data,
        homeroomTeacherId: parsed.data.homeroomTeacherId || null,
      },
    });
    await logActivity({
      actorId: admin.id,
      action: "CLASSROOM_CREATED",
      entityType: "Classroom",
      entityId: created.id,
      summary: `Menambahkan kelas baru ${created.name}.`,
    });
    revalidatePath("/admin/academics");
    revalidatePath("/admin/students");
    return { success: true };
  } catch {
    return {
      success: false,
      error: "Kelas dengan nama tersebut sudah ada pada tahun ajaran ini.",
    };
  }
}

export async function deleteClassroomAction(id: string): Promise<ActionResult> {
  const { user: admin } = await requireSuperAdmin();
  const count = await prisma.student.count({
    where: { classroomId: id, status: "ACTIVE", user: { deletedAt: null } },
  });
  if (count > 0) {
    return {
      success: false,
      error: "Tidak dapat menghapus kelas yang masih memiliki siswa aktif.",
    };
  }
  await prisma.$transaction(async (tx) => {
    await tx.teacherAssignment.deleteMany({ where: { classroomId: id } });
    await tx.roomSchedule.deleteMany({ where: { classroomId: id } });
    await tx.assignmentClass.deleteMany({ where: { classroomId: id } });
    await tx.classroom.delete({ where: { id } });
  });
  await logActivity({
    actorId: admin.id,
    action: "CLASSROOM_DELETED",
    entityType: "Classroom",
    entityId: id,
    summary: `Menghapus ruang kelas (${id}).`,
  });
  for (const path of [
    "/admin/academics",
    "/admin/teachers",
    "/admin/scheduling",
    "/admin/students",
    "/admin/dashboard",
    "/teacher/dashboard",
    "/teacher/classes",
    "/teacher/assignments",
    "/teacher/assignments/create",
    "/teacher/gradebook",
    "/student/dashboard",
    "/student/schedule",
  ]) {
    revalidatePath(path);
  }
  return { success: true };
}

export async function createSubjectAction(input: unknown): Promise<ActionResult> {
  const { user: admin } = await requireSuperAdmin();
  const parsed = subjectSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data mata pelajaran tidak valid",
    };
  }
  try {
    const subj = await prisma.subject.create({
      data: {
        code: parsed.data.code.toUpperCase(),
        name: parsed.data.name,
        description: parsed.data.description || null,
        category: parsed.data.category || null,
        majorId: parsed.data.majorId || null,
        defaultWeight: parsed.data.defaultWeight,
      },
    });
    await logActivity({
      actorId: admin.id,
      action: "SUBJECT_CREATED",
      entityType: "Subject",
      entityId: subj.id,
      summary: `Menambahkan mata pelajaran ${subj.code} - ${subj.name}.`,
    });
    revalidateSubjectPages();
    return { success: true };
  } catch {
    return { success: false, error: "Kode mata pelajaran sudah digunakan." };
  }
}

// ---- Mata pelajaran: data master yang tersambung ke penugasan guru, jadwal, tugas, dan nilai ----

function revalidateSubjectPages() {
  for (const path of [
    "/admin/academics",
    "/admin/teachers",
    "/admin/scheduling",
    "/admin/reports",
    "/admin/dashboard",
    "/teacher/classes",
    "/teacher/assignments",
    "/teacher/assignments/create",
    "/teacher/schedule",
    "/teacher/dashboard",
    "/student/schedule",
    "/student/dashboard",
  ]) {
    revalidatePath(path);
  }
}

/**
 * Hapus mapel. Penugasan guru ikut terhapus (cascade) dan jadwal ruangan
 * dilepas dari mapel ini. Mapel yang sudah punya tugas atau nilai tidak
 * bisa dihapus agar riwayat nilai siswa aman; sarankan nonaktifkan.
 */
async function deleteSubjectsInternal(ids: string[]) {
  const subjects = await prisma.subject.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      code: true,
      name: true,
      _count: {
        select: { assignments: true, grades: true, teacherAssignments: true },
      },
    },
  });

  const deletable = subjects.filter(
    (s) => s._count.assignments === 0 && s._count.grades === 0
  );
  const blocked = subjects.filter(
    (s) => s._count.assignments > 0 || s._count.grades > 0
  );

  if (deletable.length > 0) {
    await prisma.$transaction(async (tx) => {
      const delIds = deletable.map((s) => s.id);
      await tx.roomSchedule.updateMany({
        where: { subjectId: { in: delIds } },
        data: { subjectId: null },
      });
      await tx.teacherAssignment.deleteMany({
        where: { subjectId: { in: delIds } },
      });
      await tx.subject.deleteMany({ where: { id: { in: delIds } } });
    });
  }
  return { deletable, blocked };
}

export async function deleteSubjectAction(id: string): Promise<ActionResult> {
  const { user: admin } = await requireSuperAdmin();
  const { deletable, blocked } = await deleteSubjectsInternal([id]);
  if (blocked.length > 0) {
    const b = blocked[0]!;
    return {
      success: false,
      error: `${b.name} sudah dipakai di ${b._count.assignments} tugas dan ${b._count.grades} nilai, jadi tidak bisa dihapus. Nonaktifkan saja agar tidak muncul lagi di pilihan.`,
    };
  }
  if (deletable.length === 0) {
    return { success: false, error: "Mata pelajaran tidak ditemukan." };
  }
  const subj = deletable[0]!;
  await logActivity({
    actorId: admin.id,
    action: "SUBJECT_DELETED",
    entityType: "Subject",
    entityId: subj.id,
    summary: `Menghapus mata pelajaran ${subj.code} - ${subj.name}.`,
  });
  revalidateSubjectPages();
  return { success: true };
}

export async function bulkDeleteSubjectsAction(
  ids: string[]
): Promise<
  ActionResult<{ deleted: number; blocked: { name: string; reason: string }[] }>
> {
  const { user: admin } = await requireSuperAdmin();
  const unique = Array.from(new Set(ids));
  if (unique.length === 0) {
    return { success: false, error: "Tidak ada mata pelajaran yang dipilih." };
  }
  const { deletable, blocked } = await deleteSubjectsInternal(unique);

  if (deletable.length > 0) {
    await logActivity({
      actorId: admin.id,
      action: "SUBJECT_BULK_DELETED",
      entityType: "Subject",
      summary: `Menghapus ${deletable.length} mata pelajaran: ${deletable
        .map((s) => s.code)
        .join(", ")}.`,
    });
    revalidateSubjectPages();
  }

  return {
    success: deletable.length > 0,
    error:
      deletable.length === 0
        ? "Semua mapel yang dipilih sudah dipakai di tugas atau nilai. Nonaktifkan saja."
        : undefined,
    data: {
      deleted: deletable.length,
      blocked: blocked.map((b) => ({
        name: b.name,
        reason: `${b._count.assignments} tugas, ${b._count.grades} nilai`,
      })),
    },
  };
}

/** Nonaktifkan / aktifkan mapel. Mapel nonaktif hilang dari semua pilihan baru. */
export async function setSubjectActiveAction(
  ids: string[],
  isActive: boolean
): Promise<ActionResult<{ updated: number }>> {
  const { user: admin } = await requireSuperAdmin();
  const unique = Array.from(new Set(ids));
  if (unique.length === 0) {
    return { success: false, error: "Tidak ada mata pelajaran yang dipilih." };
  }
  const res = await prisma.subject.updateMany({
    where: { id: { in: unique } },
    data: { isActive },
  });
  await logActivity({
    actorId: admin.id,
    action: isActive ? "SUBJECT_ACTIVATED" : "SUBJECT_DEACTIVATED",
    entityType: "Subject",
    summary: `${isActive ? "Mengaktifkan" : "Menonaktifkan"} ${res.count} mata pelajaran.`,
  });
  revalidateSubjectPages();
  return { success: true, data: { updated: res.count } };
}

// ==================== ACADEMIC YEAR & CLASS PROMOTION ====================

export async function createAcademicYearAction(input: {
  name: string;
  startDate: string;
  endDate: string;
  setAsCurrent?: boolean;
}): Promise<ActionResult<{ id: string }>> {
  const { user: admin } = await requireSuperAdmin();
  const cleanName = input.name.trim();
  if (!cleanName) {
    return { success: false, error: "Nama tahun ajaran wajib diisi" };
  }
  const start = new Date(input.startDate);
  const end = new Date(input.endDate);
  const timeCheck = validateAcademicYearTimeWindow({
    name: cleanName,
    startDate: start,
    endDate: end,
  });
  if (!timeCheck.valid) {
    return { success: false, error: timeCheck.error };
  }
  const midMs = start.getTime() + (end.getTime() - start.getTime()) / 2;
  const midDate = new Date(midMs);

  try {
    const created = await prisma.$transaction(async (tx) => {
      if (input.setAsCurrent) {
        await tx.academicYear.updateMany({ data: { isCurrent: false } });
        await tx.semester.updateMany({ data: { isCurrent: false } });
      }
      const year = await tx.academicYear.create({
        data: {
          name: cleanName,
          startDate: start,
          endDate: end,
          isCurrent: Boolean(input.setAsCurrent),
          isPublished: true,
        },
      });
      await tx.semester.createMany({
        data: [
          {
            academicYearId: year.id,
            name: "Ganjil",
            number: 1,
            startDate: start,
            endDate: midDate,
            isCurrent: Boolean(input.setAsCurrent),
          },
          {
            academicYearId: year.id,
            name: "Genap",
            number: 2,
            startDate: midDate,
            endDate: end,
            isCurrent: false,
          },
        ],
      });
      return year;
    });

    await logActivity({
      actorId: admin.id,
      action: "ACADEMIC_YEAR_CREATED",
      entityType: "AcademicYear",
      entityId: created.id,
      summary: `Membuat tahun ajaran ${created.name}.`,
    });
    revalidatePath("/admin/academic-years");
    return { success: true, data: { id: created.id } };
  } catch {
    return { success: false, error: "Tahun ajaran tersebut sudah ada." };
  }
}

export async function setActiveSemesterAction(
  semesterId: string
): Promise<ActionResult> {
  const { user: admin } = await requireSuperAdmin();
  const [sem, activeYear] = await Promise.all([
    prisma.semester.findUnique({
      where: { id: semesterId },
      include: { academicYear: true },
    }),
    prisma.academicYear.findFirst({ where: { isCurrent: true } }),
  ]);
  if (!sem) return { success: false, error: "Semester tidak ditemukan" };

  const now = new Date();
  const realPeriod = getRealTimeAcademicPeriod(now);

  // Larang mundur ke tahun ajaran yang sudah selesai / tahun sebelumnya
  if (
    sem.academicYear.endDate.getFullYear() < realPeriod.maxAllowedEndYear ||
    (activeYear && sem.academicYear.startDate < activeYear.startDate)
  ) {
    return {
      success: false,
      error: `Tidak dapat kembali ke tahun ajaran sebelumnya (${sem.academicYear.name}). Gunakan tombol "Pulihkan ke Periode Sekarang" bila salah pilih tahun.`,
    };
  }

  const timeCheck = validateSemesterActivationTime(
    {
      startDate: sem.startDate,
      label: sem.name,
      academicYearName: sem.academicYear.name,
      endYear: sem.academicYear.endDate.getFullYear(),
    },
    now
  );
  if (!timeCheck.valid) {
    return { success: false, error: timeCheck.error };
  }

  await prisma.$transaction(async (tx) => {
    await tx.academicYear.updateMany({ data: { isCurrent: false } });
    await tx.semester.updateMany({ data: { isCurrent: false } });
    await tx.academicYear.update({
      where: { id: sem.academicYearId },
      data: { isCurrent: true },
    });
    await tx.semester.update({
      where: { id: semesterId },
      data: { isCurrent: true },
    });
  });

  await logActivity({
    actorId: admin.id,
    action: "ACTIVE_SEMESTER_CHANGED",
    entityType: "Semester",
    entityId: semesterId,
    summary: `Mengaktifkan ${sem.academicYear.name} Semester ${sem.name}.`,
  });

  for (const path of [
    "/admin/academic-years",
    "/admin/academics",
    "/admin/teachers",
    "/admin/students",
    "/admin/scheduling",
    "/admin/settings",
    "/admin/dashboard",
    "/teacher/dashboard",
    "/teacher/classes",
    "/teacher/schedule",
    "/student/dashboard",
    "/student/schedule",
  ]) {
    revalidatePath(path);
  }
  return { success: true };
}

/**
 * Pengaman jika admin tidak sengaja salah mengaktifkan/membuat tahun ajaran di luar periode berjalan:
 * mengembalikan status aktif ke tahun ajaran & semester berjalan sesuai waktu server.
 */
export async function recoverCurrentAcademicPeriodAction(): Promise<
  ActionResult<{ academicYearName: string; semesterName: string }>
> {
  const { user: admin } = await requireSuperAdmin();
  const realPeriod = getRealTimeAcademicPeriod(new Date());

  const targetYear = await prisma.academicYear.findUnique({
    where: { name: realPeriod.academicYearName },
    include: { semesters: { orderBy: { number: "asc" } } },
  });
  if (!targetYear) {
    return {
      success: false,
      error: `Tahun ajaran berjalan (${realPeriod.academicYearName}) belum terdaftar.`,
    };
  }

  const targetSem =
    targetYear.semesters.find((s) => s.number === realPeriod.semesterNumber) ??
    targetYear.semesters[0];
  if (!targetSem) {
    return {
      success: false,
      error: `Semester pada ${targetYear.name} tidak ditemukan.`,
    };
  }

  await prisma.$transaction(async (tx) => {
    await tx.academicYear.updateMany({ data: { isCurrent: false } });
    await tx.semester.updateMany({ data: { isCurrent: false } });
    await tx.academicYear.update({
      where: { id: targetYear.id },
      data: { isCurrent: true },
    });
    await tx.semester.update({
      where: { id: targetSem.id },
      data: { isCurrent: true },
    });
  });

  await logActivity({
    actorId: admin.id,
    action: "ACADEMIC_PERIOD_RECOVERED",
    entityType: "AcademicYear",
    entityId: targetYear.id,
    summary: `Memulihkan periode aktif ke waktu nyata: ${targetYear.name} Semester ${targetSem.name}.`,
  });

  for (const path of [
    "/admin/academic-years",
    "/admin/academics",
    "/admin/teachers",
    "/admin/students",
    "/admin/scheduling",
    "/admin/settings",
    "/admin/dashboard",
    "/teacher/dashboard",
    "/teacher/classes",
    "/teacher/schedule",
    "/student/dashboard",
    "/student/schedule",
  ]) {
    revalidatePath(path);
  }
  return {
    success: true,
    data: {
      academicYearName: targetYear.name,
      semesterName: targetSem.name,
    },
  };
}

export async function applyPromotionBatchAction(params: {
  targetAcademicYearId: string;
  decisions: {
    studentId: string;
    action: ClassHistoryStatus;
    targetGradeLevelId: string;
    targetMajorId: string;
    targetClassroomId: string | null;
    notes?: string;
  }[];
}): Promise<ActionResult<{ processed: number }>> {
  const { user: admin } = await requireSuperAdmin();

  const targetYear = await prisma.academicYear.findUnique({
    where: { id: params.targetAcademicYearId },
  });
  if (!targetYear) {
    return { success: false, error: "Tahun ajaran tujuan tidak ditemukan." };
  }

  await prisma.$transaction(async (tx) => {
    for (const d of params.decisions) {
      await tx.studentClassHistory.updateMany({
        where: { studentId: d.studentId, isLatest: true },
        data: { isLatest: false },
      });

      const nextStudentStatus: StudentStatus =
        d.action === "GRADUATED"
          ? "ALUMNI"
          : d.action === "TRANSFERRED_OUT"
            ? "TRANSFERRED_OUT"
            : "ACTIVE";

      await tx.student.update({
        where: { id: d.studentId },
        data: {
          gradeLevelId: d.targetGradeLevelId,
          majorId: d.targetMajorId,
          classroomId:
            nextStudentStatus === "ACTIVE" ? d.targetClassroomId : null,
          status: nextStudentStatus,
        },
      });

      await tx.studentClassHistory.create({
        data: {
          studentId: d.studentId,
          classroomId:
            nextStudentStatus === "ACTIVE" ? d.targetClassroomId : null,
          academicYearId: targetYear.id,
          gradeLevelId: d.targetGradeLevelId,
          majorId: d.targetMajorId,
          status: d.action,
          isLatest: true,
          notes: d.notes || null,
        },
      });
    }

    await tx.academicYear.update({
      where: { id: targetYear.id },
      data: { promotionApplied: true, isCurrent: true, isPublished: true },
    });
  });

  await logActivity({
    actorId: admin.id,
    action: "CLASS_PROMOTION_APPLIED",
    entityType: "AcademicYear",
    entityId: targetYear.id,
    summary: `Menerapkan kenaikan kelas untuk ${params.decisions.length} siswa ke Tahun Ajaran ${targetYear.name}.`,
  });

  revalidatePath("/admin/academic-years");
  revalidatePath("/admin/students");
  revalidatePath("/admin/dashboard");
  return { success: true, data: { processed: params.decisions.length } };
}

/**
 * Mulai tahun ajaran baru secara otomatis dalam satu proses:
 * - kelas naik utuh (X -> XI, XI -> XII), teman sekelas tetap bersama
 * - tingkat tertinggi (XII) menjadi alumni
 * - kelas X baru dibuat kosong, siap diisi siswa baru (lewat scan/impor)
 * - penugasan guru, wali kelas, dan jadwal ruangan diikutkan sesuai nama kelas
 * - siswa tinggal kelas dikecualikan lewat retainedStudentIds
 * Riwayat kelas dan nilai tahun lama tidak diubah.
 */
export async function startNewAcademicYearAction(input: {
  name: string;
  startDate: string;
  endDate: string;
  classroomIds: string[];
  retainedStudentIds: string[];
  carryTeaching: boolean;
  carryHomeroom: boolean;
  carrySchedules: boolean;
  createIntakeClasses: boolean;
}): Promise<
  ActionResult<{
    promoted: number;
    graduated: number;
    retained: number;
    classesCreated: number;
  }>
> {
  const { user: admin } = await requireSuperAdmin();

  const name = input.name.trim();
  if (!name) return { success: false, error: "Nama tahun ajaran wajib diisi." };
  const start = new Date(input.startDate);
  const end = new Date(input.endDate);
  const timeCheck = validateAcademicYearTimeWindow({
    name,
    startDate: start,
    endDate: end,
  });
  if (!timeCheck.valid) {
    return { success: false, error: timeCheck.error };
  }
  if (input.classroomIds.length === 0) {
    return { success: false, error: "Pilih minimal satu kelas yang ikut dipindahkan." };
  }
  if (await prisma.academicYear.findUnique({ where: { name } })) {
    return { success: false, error: `Tahun ajaran ${name} sudah ada.` };
  }

  const [grades, sources, oldSemester] = await Promise.all([
    prisma.gradeLevel.findMany({ orderBy: { order: "asc" } }),
    prisma.classroom.findMany({
      where: { id: { in: input.classroomIds } },
      include: {
        gradeLevel: { select: { id: true, code: true, order: true } },
        teacherAssignments: {
          where: { isActive: true },
          select: { teacherId: true, subjectId: true },
        },
        students: {
          where: { status: "ACTIVE", user: { deletedAt: null } },
          select: { id: true },
        },
      },
    }),
    prisma.semester.findFirst({ where: { isCurrent: true } }),
  ]);
  if (sources.length === 0) {
    return { success: false, error: "Kelas yang dipilih tidak ditemukan." };
  }

  const retained = new Set(input.retainedStudentIds);
  const gradeInfo = grades.map((g) => ({ id: g.id, code: g.code, order: g.order }));
  const sourceByName = new Map(sources.map((c) => [c.name, c]));

  const result = { promoted: 0, graduated: 0, retained: 0, classesCreated: 0 };

  await prisma.$transaction(
    async (tx) => {
      // 1) Tahun ajaran + semester baru, langsung aktif
      await tx.academicYear.updateMany({ data: { isCurrent: false } });
      await tx.semester.updateMany({ data: { isCurrent: false } });
      const midMs = start.getTime() + (end.getTime() - start.getTime()) / 2;
      const year = await tx.academicYear.create({
        data: {
          name,
          startDate: start,
          endDate: end,
          isCurrent: true,
          isPublished: true,
          promotionApplied: true,
        },
      });
      const ganjil = await tx.semester.create({
        data: {
          academicYearId: year.id,
          name: "Ganjil",
          number: 1,
          startDate: start,
          endDate: new Date(midMs),
          isCurrent: true,
        },
      });
      await tx.semester.create({
        data: {
          academicYearId: year.id,
          name: "Genap",
          number: 2,
          startDate: new Date(midMs),
          endDate: end,
          isCurrent: false,
        },
      });

      // 2) Kelas tahun baru dibuat sesuai kebutuhan (satu kelas per nama)
      const created = new Map<string, string>(); // nama -> id kelas baru
      const getOrCreateClass = async (
        className: string,
        majorId: string,
        gradeLevelId: string,
        capacity: number
      ) => {
        const existing = created.get(className);
        if (existing) return existing;
        const c = await tx.classroom.create({
          data: {
            name: className,
            majorId,
            gradeLevelId,
            academicYearId: year.id,
            capacity,
          },
        });
        created.set(className, c.id);
        result.classesCreated++;
        return c.id;
      };

      const moveStudents = async (
        studentIds: string[],
        targetClassId: string | null,
        gradeLevelId: string,
        majorId: string,
        action: "PROMOTED" | "RETAINED" | "GRADUATED"
      ) => {
        if (studentIds.length === 0) return;
        await tx.studentClassHistory.updateMany({
          where: { studentId: { in: studentIds }, isLatest: true },
          data: { isLatest: false },
        });
        await tx.student.updateMany({
          where: { id: { in: studentIds } },
          data:
            action === "GRADUATED"
              ? { status: "ALUMNI", classroomId: null, gradeLevelId, majorId }
              : { status: "ACTIVE", classroomId: targetClassId, gradeLevelId, majorId },
        });
        await tx.studentClassHistory.createMany({
          data: studentIds.map((studentId) => ({
            studentId,
            classroomId: action === "GRADUATED" ? null : targetClassId,
            academicYearId: year.id,
            gradeLevelId,
            majorId,
            status: action,
            isLatest: true,
            notes:
              action === "RETAINED"
                ? "Tinggal kelas"
                : action === "GRADUATED"
                  ? "Lulus"
                  : "Naik kelas otomatis",
          })),
        });
      };

      for (const c of sources) {
        const ids = c.students.map((s) => s.id);
        const stay = ids.filter((id) => retained.has(id));
        const go = ids.filter((id) => !retained.has(id));
        const next = nextGrade(gradeInfo, c.gradeLevel.id);

        // tinggal kelas: ke kelas bernama sama di tahun baru (tingkat sama)
        if (stay.length > 0) {
          const targetId = await getOrCreateClass(
            c.name,
            c.majorId,
            c.gradeLevelId,
            c.capacity
          );
          await moveStudents(stay, targetId, c.gradeLevelId, c.majorId, "RETAINED");
          result.retained += stay.length;
        }

        if (!next) {
          await moveStudents(go, null, c.gradeLevelId, c.majorId, "GRADUATED");
          result.graduated += go.length;
        } else {
          const toName = nextClassroomName(c.name, c.gradeLevel.code, next.code);
          const targetId = await getOrCreateClass(toName, c.majorId, next.id, c.capacity);
          await moveStudents(go, targetId, next.id, c.majorId, "PROMOTED");
          result.promoted += go.length;
        }

        // kelas tingkat pertama: siapkan kelas kosong untuk siswa baru
        if (input.createIntakeClasses && c.gradeLevel.order === gradeInfo[0]?.order) {
          await getOrCreateClass(c.name, c.majorId, c.gradeLevelId, c.capacity);
        }
      }

      // 3) Ikutkan guru, wali kelas, jadwal: kelas baru bernama N mewarisi kelas lama bernama N
      const usedHomeroom = new Set<string>();
      for (const [className, newId] of created) {
        const old = sourceByName.get(className);
        if (!old) continue;

        if (input.carryTeaching && old.teacherAssignments.length > 0) {
          await tx.teacherAssignment.createMany({
            data: old.teacherAssignments.map((a) => ({
              teacherId: a.teacherId,
              subjectId: a.subjectId,
              classroomId: newId,
              academicYearId: year.id,
            })),
            skipDuplicates: true,
          });
        }

        if (
          input.carryHomeroom &&
          old.homeroomTeacherId &&
          !usedHomeroom.has(old.homeroomTeacherId)
        ) {
          usedHomeroom.add(old.homeroomTeacherId);
          await tx.classroom.update({
            where: { id: newId },
            data: { homeroomTeacherId: old.homeroomTeacherId },
          });
        }
      }

      if (input.carrySchedules && oldSemester) {
        const oldSchedules = await tx.roomSchedule.findMany({
          where: {
            semesterId: oldSemester.id,
            status: "ACTIVE",
            isRecurring: true,
            scheduleType: "CLASS",
            classroomId: { in: sources.map((c) => c.id) },
          },
        });
        const nameById = new Map(sources.map((c) => [c.id, c.name]));
        const rows = oldSchedules.flatMap((sch) => {
          const newClassId = created.get(nameById.get(sch.classroomId) ?? "");
          if (!newClassId) return [];
          return [
            {
              roomId: sch.roomId,
              classroomId: newClassId,
              subjectId: sch.subjectId,
              teacherId: input.carryTeaching ? sch.teacherId : null,
              semesterId: ganjil.id,
              title: sch.title,
              scheduleDate: start,
              dayOfWeek: sch.dayOfWeek,
              startTime: sch.startTime,
              endTime: sch.endTime,
              startMinutes: sch.startMinutes,
              endMinutes: sch.endMinutes,
              isRecurring: true,
              scheduleType: "CLASS" as const,
              status: "ACTIVE" as const,
              createdById: admin.id,
            },
          ];
        });
        if (rows.length > 0) await tx.roomSchedule.createMany({ data: rows });
      }
    },
    { timeout: 120_000, maxWait: 15_000 }
  );

  await logActivity({
    actorId: admin.id,
    action: "ACADEMIC_YEAR_STARTED",
    entityType: "AcademicYear",
    summary: `Memulai tahun ajaran ${name}: ${result.promoted} naik kelas, ${result.graduated} lulus, ${result.retained} tinggal kelas, ${result.classesCreated} kelas baru.`,
  });

  for (const path of [
    "/admin/academic-years",
    "/admin/academics",
    "/admin/students",
    "/admin/teachers",
    "/admin/scheduling",
    "/admin/dashboard",
    "/teacher/dashboard",
    "/teacher/classes",
    "/student/dashboard",
    "/student/schedule",
  ]) {
    revalidatePath(path);
  }
  return { success: true, data: result };
}

// ==================== ROOMS & DRAG-AND-DROP SCHEDULING ====================

export async function saveRoomAction(
  input: unknown,
  roomId?: string
): Promise<ActionResult> {
  const { user: admin } = await requireSuperAdmin();
  const parsed = roomSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data ruangan tidak valid",
    };
  }

  try {
    if (roomId) {
      await prisma.schoolRoom.update({
        where: { id: roomId },
        data: {
          ...parsed.data,
          code: parsed.data.code.toUpperCase(),
          description: parsed.data.description || null,
        },
      });
    } else {
      await prisma.schoolRoom.create({
        data: {
          ...parsed.data,
          code: parsed.data.code.toUpperCase(),
          description: parsed.data.description || null,
        },
      });
    }

    await logActivity({
      actorId: admin.id,
      action: roomId ? "ROOM_UPDATED" : "ROOM_CREATED",
      entityType: "SchoolRoom",
      entityId: roomId,
      summary: `${roomId ? "Memperbarui" : "Menambahkan"} ruangan ${parsed.data.name}.`,
    });

    revalidatePath("/admin/rooms");
    revalidatePath("/admin/scheduling");
    return { success: true };
  } catch {
    return { success: false, error: "Kode ruangan sudah digunakan." };
  }
}

export async function saveRoomScheduleAction(
  input: unknown,
  scheduleId?: string
): Promise<ActionResult<{ id: string }>> {
  const { user: admin } = await requireSuperAdmin();
  const parsed = roomScheduleSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data jadwal tidak valid",
    };
  }

  const d = parsed.data;
  const startMinutes = timeToMinutes(d.startTime);
  const endMinutes = timeToMinutes(d.endTime);

  if (endMinutes <= startMinutes) {
    return {
      success: false,
      error: "Jam selesai harus lebih besar daripada jam mulai.",
    };
  }

  const room = await prisma.schoolRoom.findUnique({ where: { id: d.roomId } });
  if (!room) return { success: false, error: "Ruangan tidak ditemukan." };
  if (room.status === "MAINTENANCE" || room.status === "UNAVAILABLE") {
    return {
      success: false,
      error: `Ruangan ${room.name} sedang berstatus ${room.status} dan tidak dapat dijadwalkan.`,
    };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      // 1. Room conflict check (same room, same dayOfWeek, overlapping time)
      const roomConflict = await tx.roomSchedule.findFirst({
        where: {
          status: "ACTIVE",
          semesterId: d.semesterId,
          roomId: d.roomId,
          dayOfWeek: d.dayOfWeek,
          ...(scheduleId ? { id: { not: scheduleId } } : {}),
          startMinutes: { lt: endMinutes },
          endMinutes: { gt: startMinutes },
        },
        include: { classroom: { select: { name: true } } },
      });

      if (roomConflict) {
        throw new Error(
          `Konflik ruangan: ${room.name} sudah digunakan oleh ${roomConflict.classroom.name} pada ${roomConflict.startTime}–${roomConflict.endTime}.`
        );
      }

      // 2. Classroom conflict check (same class, same dayOfWeek, overlapping time)
      const classConflict = await tx.roomSchedule.findFirst({
        where: {
          status: "ACTIVE",
          semesterId: d.semesterId,
          classroomId: d.classroomId,
          dayOfWeek: d.dayOfWeek,
          ...(scheduleId ? { id: { not: scheduleId } } : {}),
          startMinutes: { lt: endMinutes },
          endMinutes: { gt: startMinutes },
        },
        include: { room: { select: { name: true } } },
      });

      if (classConflict) {
        throw new Error(
          `Konflik kelas: Kelas sudah dijadwalkan di ${classConflict.room.name} pada ${classConflict.startTime}–${classConflict.endTime}.`
        );
      }

      // Resolve teacherId otomatis dari penugasan kelas jika mapel dipilih
      let effectiveTeacherId = d.teacherId || null;
      if (!effectiveTeacherId && d.subjectId) {
        const assignment = await tx.teacherAssignment.findFirst({
          where: {
            classroomId: d.classroomId,
            subjectId: d.subjectId,
            isActive: true,
            academicYear: { isCurrent: true },
          },
          select: { teacherId: true },
        });
        effectiveTeacherId = assignment?.teacherId ?? null;
      }

      // 3. Teacher conflict check (same teacher, same dayOfWeek, overlapping time)
      if (effectiveTeacherId) {
        const teacherConflict = await tx.roomSchedule.findFirst({
          where: {
            status: "ACTIVE",
            semesterId: d.semesterId,
            teacherId: effectiveTeacherId,
            dayOfWeek: d.dayOfWeek,
            ...(scheduleId ? { id: { not: scheduleId } } : {}),
            startMinutes: { lt: endMinutes },
            endMinutes: { gt: startMinutes },
          },
          include: {
            classroom: { select: { name: true } },
            room: { select: { name: true } },
          },
        });
        if (teacherConflict) {
          throw new Error(
            `Konflik guru: Guru pengajar sudah dijadwalkan di kelas ${teacherConflict.classroom.name} (${teacherConflict.room.name}) pada ${teacherConflict.startTime}–${teacherConflict.endTime}.`
          );
        }
      }

      if (scheduleId) {
        const updated = await tx.roomSchedule.update({
          where: { id: scheduleId },
          data: {
            roomId: d.roomId,
            classroomId: d.classroomId,
            subjectId: d.subjectId || null,
            teacherId: effectiveTeacherId,
            semesterId: d.semesterId,
            title: d.title || null,
            scheduleDate: new Date(d.scheduleDate),
            dayOfWeek: d.dayOfWeek,
            startTime: d.startTime,
            endTime: d.endTime,
            startMinutes,
            endMinutes,
            isRecurring: d.isRecurring,
            scheduleType: d.scheduleType,
          },
        });
        await tx.roomScheduleHistory.create({
          data: {
            roomScheduleId: updated.id,
            action: "MOVED_OR_UPDATED",
            details: `Dipindahkan/diubah ke ${room.name} (${d.startTime}–${d.endTime}, hari ke-${d.dayOfWeek}).`,
            changedById: admin.id,
          },
        });
        return updated;
      }

      const created = await tx.roomSchedule.create({
        data: {
          roomId: d.roomId,
          classroomId: d.classroomId,
          subjectId: d.subjectId || null,
          teacherId: effectiveTeacherId,
          semesterId: d.semesterId,
          title: d.title || null,
          scheduleDate: new Date(d.scheduleDate),
          dayOfWeek: d.dayOfWeek,
          startTime: d.startTime,
          endTime: d.endTime,
          startMinutes,
          endMinutes,
          isRecurring: d.isRecurring,
          scheduleType: d.scheduleType,
          status: "ACTIVE",
          createdById: admin.id,
        },
      });
      await tx.roomScheduleHistory.create({
        data: {
          roomScheduleId: created.id,
          action: "CREATED",
          details: `Dijadwalkan di ${room.name} (${d.startTime}–${d.endTime}, hari ke-${d.dayOfWeek}).`,
          changedById: admin.id,
        },
      });
      return created;
    });

    // Kirim notifikasi ke guru & siswa kelas terkait agar jadwal langsung terintegrasi
    const [classroomInfo, subjectInfo, teacherInfo, classStudents] =
      await Promise.all([
        prisma.classroom.findUnique({
          where: { id: d.classroomId },
          select: { name: true },
        }),
        d.subjectId
          ? prisma.subject.findUnique({
              where: { id: d.subjectId },
              select: { name: true },
            })
          : Promise.resolve(null),
        result.teacherId
          ? prisma.teacher.findUnique({
              where: { id: result.teacherId },
              select: { userId: true },
            })
          : Promise.resolve(null),
        prisma.student.findMany({
          where: {
            classroomId: d.classroomId,
            status: "ACTIVE",
            user: { deletedAt: null },
          },
          select: { userId: true },
        }),
      ]);

    const dayLabel = ["", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"][
      d.dayOfWeek
    ] ?? `Hari ${d.dayOfWeek}`;
    const subjectLabel = subjectInfo?.name ?? d.title ?? "Pelajaran";
    const notifTitle = scheduleId
      ? `Jadwal ${classroomInfo?.name ?? "Kelas"} Diperbarui`
      : `Jadwal Baru ${classroomInfo?.name ?? "Kelas"}`;
    const notifMsg = `${subjectLabel} · ${dayLabel}, ${d.startTime}–${d.endTime} di ${room.name}.`;

    const notifRows: {
      userId: string;
      type: "SCHEDULE_CHANGE";
      title: string;
      message: string;
      link: string;
    }[] = classStudents.map((st) => ({
      userId: st.userId,
      type: "SCHEDULE_CHANGE" as const,
      title: notifTitle,
      message: notifMsg,
      link: "/student/schedule",
    }));
    if (teacherInfo?.userId) {
      notifRows.push({
        userId: teacherInfo.userId,
        type: "SCHEDULE_CHANGE",
        title: scheduleId
          ? `Jadwal Mengajar ${classroomInfo?.name ?? ""} Diperbarui`
          : `Jadwal Mengajar Baru: ${classroomInfo?.name ?? ""}`,
        message: notifMsg,
        link: "/teacher/schedule",
      });
    }
    if (notifRows.length > 0) {
      await prisma.notification.createMany({ data: notifRows });
    }

    await logActivity({
      actorId: admin.id,
      action: scheduleId ? "ROOM_SCHEDULE_UPDATED" : "ROOM_SCHEDULE_CREATED",
      entityType: "RoomSchedule",
      entityId: result.id,
      summary: `${scheduleId ? "Memperbarui" : "Menambahkan"} jadwal di ${room.name} (${d.startTime}–${d.endTime}).`,
    });

    for (const path of [
      "/admin/scheduling",
      "/admin/dashboard",
      "/teacher/schedule",
      "/teacher/dashboard",
      "/teacher/classes",
      "/student/schedule",
      "/student/dashboard",
    ]) {
      revalidatePath(path);
    }
    return { success: true, data: { id: result.id } };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Gagal menyimpan jadwal.",
    };
  }
}

/**
 * Isi jadwal mapel satu kelas sekaligus (banyak hari/jam dalam satu kali simpan).
 * Slot yang bentrok dilewati dan dilaporkan, sisanya tetap disimpan.
 */
export async function bulkSaveRoomSchedulesAction(input: {
  semesterId: string;
  classroomId: string;
  roomId: string;
  items: {
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    subjectId: string;
    roomId?: string;
  }[];
}): Promise<ActionResult<{ created: number; skipped: string[] }>> {
  const { user: admin } = await requireSuperAdmin();

  if (input.items.length === 0) {
    return { success: false, error: "Pilih minimal satu mata pelajaran." };
  }
  if (input.items.length > 80) {
    return { success: false, error: "Terlalu banyak slot dalam satu kali simpan." };
  }

  const [classroom, rooms, subjects, teachings] = await Promise.all([
    prisma.classroom.findUnique({
      where: { id: input.classroomId },
      select: { id: true, name: true },
    }),
    prisma.schoolRoom.findMany({
      select: { id: true, name: true, status: true },
    }),
    prisma.subject.findMany({ select: { id: true, name: true } }),
    prisma.teacherAssignment.findMany({
      where: {
        classroomId: input.classroomId,
        isActive: true,
        academicYear: { isCurrent: true },
      },
      select: { subjectId: true, teacherId: true },
    }),
  ]);
  if (!classroom) return { success: false, error: "Kelas tidak ditemukan." };

  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const subjectMap = new Map(subjects.map((x) => [x.id, x.name]));
  const teacherBySubject = new Map(teachings.map((t) => [t.subjectId, t.teacherId]));

  let created = 0;
  const skipped: string[] = [];
  const today = new Date();

  for (const item of input.items) {
    const roomId = item.roomId || input.roomId;
    const room = roomMap.get(roomId);
    const label = `${subjectMap.get(item.subjectId) ?? "Mapel"} (hari ${item.dayOfWeek}, ${item.startTime}–${item.endTime})`;
    const startMinutes = timeToMinutes(item.startTime);
    const endMinutes = timeToMinutes(item.endTime);

    if (!room || room.status === "MAINTENANCE" || room.status === "UNAVAILABLE") {
      skipped.push(`${label}: ruangan tidak tersedia`);
      continue;
    }
    if (endMinutes <= startMinutes || item.dayOfWeek < 1 || item.dayOfWeek > 7) {
      skipped.push(`${label}: waktu tidak valid`);
      continue;
    }

    try {
      await prisma.$transaction(async (tx) => {
        const overlap = {
          status: "ACTIVE" as const,
          semesterId: input.semesterId,
          dayOfWeek: item.dayOfWeek,
          startMinutes: { lt: endMinutes },
          endMinutes: { gt: startMinutes },
        };
        const roomConflict = await tx.roomSchedule.findFirst({
          where: { ...overlap, roomId },
          include: { classroom: { select: { name: true } } },
        });
        if (roomConflict) {
          throw new Error(`${room.name} dipakai ${roomConflict.classroom.name}`);
        }
        const classConflict = await tx.roomSchedule.findFirst({
          where: { ...overlap, classroomId: input.classroomId },
          include: { room: { select: { name: true } } },
        });
        if (classConflict) {
          throw new Error(`kelas sudah dijadwalkan di ${classConflict.room.name}`);
        }
        const resolvedTeacherId = teacherBySubject.get(item.subjectId) ?? null;
        if (resolvedTeacherId) {
          const teacherConflict = await tx.roomSchedule.findFirst({
            where: { ...overlap, teacherId: resolvedTeacherId },
            include: { classroom: { select: { name: true } } },
          });
          if (teacherConflict) {
            throw new Error(
              `guru pengajar sedang mengajar kelas ${teacherConflict.classroom.name}`
            );
          }
        }
        const row = await tx.roomSchedule.create({
          data: {
            roomId,
            classroomId: input.classroomId,
            subjectId: item.subjectId,
            teacherId: resolvedTeacherId,
            semesterId: input.semesterId,
            title: null,
            scheduleDate: today,
            dayOfWeek: item.dayOfWeek,
            startTime: item.startTime,
            endTime: item.endTime,
            startMinutes,
            endMinutes,
            isRecurring: true,
            scheduleType: "CLASS",
            status: "ACTIVE",
            createdById: admin.id,
          },
        });
        await tx.roomScheduleHistory.create({
          data: {
            roomScheduleId: row.id,
            action: "CREATED",
            details: `Dijadwalkan massal di ${room.name} (${item.startTime}–${item.endTime}, hari ke-${item.dayOfWeek}).`,
            changedById: admin.id,
          },
        });
      });
      created++;
    } catch (error) {
      skipped.push(
        `${label}: ${error instanceof Error ? error.message : "gagal disimpan"}`
      );
    }
  }

  if (created > 0) {
    const teacherIds = [...new Set(
      input.items
        .map((i) => teacherBySubject.get(i.subjectId))
        .filter((x): x is string => Boolean(x))
    )];
    const [studentsInClass, teachersInvolved] = await Promise.all([
      prisma.student.findMany({
        where: {
          classroomId: input.classroomId,
          status: "ACTIVE",
          user: { deletedAt: null },
        },
        select: { userId: true },
      }),
      teacherIds.length > 0
        ? prisma.teacher.findMany({
            where: { id: { in: teacherIds } },
            select: { userId: true },
          })
        : Promise.resolve([]),
    ]);
    const bulkNotifs = [
      ...studentsInClass.map((st) => ({
        userId: st.userId,
        type: "SCHEDULE_CHANGE" as const,
        title: `Jadwal Pelajaran ${classroom.name} Diperbarui`,
        message: `${created} slot jadwal mata pelajaran & ruangan baru saja ditetapkan.`,
        link: "/student/schedule",
      })),
      ...teachersInvolved.map((t) => ({
        userId: t.userId,
        type: "SCHEDULE_CHANGE" as const,
        title: `Jadwal Mengajar ${classroom.name}`,
        message: `Admin menambahkan ${created} jadwal pelajaran untuk kelas ${classroom.name}.`,
        link: "/teacher/schedule",
      })),
    ];
    if (bulkNotifs.length > 0) {
      await prisma.notification.createMany({ data: bulkNotifs });
    }
  }

  await logActivity({
    actorId: admin.id,
    action: "ROOM_SCHEDULE_BULK_CREATED",
    entityType: "RoomSchedule",
    entityId: input.classroomId,
    summary: `Mengisi ${created} jadwal massal untuk kelas ${classroom.name} (${skipped.length} dilewati).`,
  });

  for (const path of [
    "/admin/scheduling",
    "/admin/dashboard",
    "/teacher/schedule",
    "/teacher/dashboard",
    "/teacher/classes",
    "/student/schedule",
    "/student/dashboard",
  ]) {
    revalidatePath(path);
  }
  return { success: true, data: { created, skipped } };
}

export async function cancelRoomScheduleAction(
  scheduleId: string
): Promise<ActionResult> {
  const { user: admin } = await requireSuperAdmin();
  const existing = await prisma.roomSchedule.findUnique({
    where: { id: scheduleId },
    include: {
      classroom: { select: { id: true, name: true } },
      subject: { select: { name: true } },
      room: { select: { name: true } },
      teacher: { select: { userId: true } },
    },
  });

  await prisma.$transaction(async (tx) => {
    await tx.roomSchedule.update({
      where: { id: scheduleId },
      data: { status: "CANCELLED" },
    });
    await tx.roomScheduleHistory.create({
      data: {
        roomScheduleId: scheduleId,
        action: "CANCELLED",
        details: "Jadwal dibatalkan oleh Super Admin.",
        changedById: admin.id,
      },
    });
  });

  if (existing) {
    const classStudents = await prisma.student.findMany({
      where: {
        classroomId: existing.classroomId,
        status: "ACTIVE",
        user: { deletedAt: null },
      },
      select: { userId: true },
    });
    const label = `${existing.subject?.name ?? existing.title ?? "Jadwal"} (${existing.startTime}–${existing.endTime}, ${existing.room.name})`;
    const notifs = [
      ...classStudents.map((st) => ({
        userId: st.userId,
        type: "SCHEDULE_CHANGE" as const,
        title: `Jadwal ${existing.classroom.name} Dibatalkan`,
        message: `${label} dibatalkan oleh admin.`,
        link: "/student/schedule",
      })),
      ...(existing.teacher?.userId
        ? [
            {
              userId: existing.teacher.userId,
              type: "SCHEDULE_CHANGE" as const,
              title: `Jadwal Mengajar ${existing.classroom.name} Dibatalkan`,
              message: `${label} dibatalkan oleh admin.`,
              link: "/teacher/schedule",
            },
          ]
        : []),
    ];
    if (notifs.length > 0) {
      await prisma.notification.createMany({ data: notifs });
    }
  }

  await logActivity({
    actorId: admin.id,
    action: "ROOM_SCHEDULE_CANCELLED",
    entityType: "RoomSchedule",
    entityId: scheduleId,
    summary: `Membatalkan jadwal ruangan ${existing ? `${existing.classroom.name} - ${existing.room.name}` : scheduleId}.`,
  });

  for (const path of [
    "/admin/scheduling",
    "/admin/dashboard",
    "/teacher/schedule",
    "/teacher/dashboard",
    "/teacher/classes",
    "/student/schedule",
    "/student/dashboard",
  ]) {
    revalidatePath(path);
  }
  return { success: true };
}

// ==================== ACHIEVEMENT VERIFICATION ====================

export async function verifyAchievementAction(
  achievementId: string,
  decision: VerificationStatus,
  notes?: string
): Promise<ActionResult> {
  const { user: admin } = await requireSuperAdmin();
  const ach = await prisma.achievement.findUnique({
    where: { id: achievementId },
    include: { student: { select: { userId: true } } },
  });
  if (!ach) return { success: false, error: "Pencapaian tidak ditemukan" };

  await prisma.$transaction(async (tx) => {
    await tx.achievement.update({
      where: { id: achievementId },
      data: {
        verificationStatus: decision,
        verifiedById: admin.id,
        verifiedAt: new Date(),
        verificationNotes: notes?.trim() || null,
      },
    });

    await tx.notification.create({
      data: {
        userId: ach.student.userId,
        type: "ACHIEVEMENT_VERIFIED",
        title:
          decision === "VERIFIED"
            ? "Pencapaian Diverifikasi"
            : "Pencapaian Ditolak",
        message: `"${ach.title}" telah berstatus ${decision}.`,
        link: "/student/achievements",
      },
    });
  });

  await logActivity({
    actorId: admin.id,
    action: "ACHIEVEMENT_REVIEWED",
    entityType: "Achievement",
    entityId: achievementId,
    summary: `Memverifikasi prestasi "${ach.title}" menjadi ${decision}.`,
  });

  revalidatePath("/admin/achievements");
  revalidatePath("/student/achievements");
  return { success: true };
}

// ==================== ANNOUNCEMENTS & SETTINGS ====================

export async function createAnnouncementByAdminAction(
  input: unknown
): Promise<ActionResult> {
  const { user: admin } = await requireSuperAdmin();
  const parsed = announcementSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Pengumuman tidak valid",
    };
  }
  const d = parsed.data;
  const created = await prisma.announcement.create({
    data: {
      createdById: admin.id,
      title: d.title,
      content: d.content,
      attachmentUrl: d.attachmentUrl || null,
      attachmentName: d.attachmentName || null,
      targetType: d.targetType,
      targetMajorId: d.targetMajorId || null,
      targetGradeLevelId: d.targetGradeLevelId || null,
      targetClassroomId: d.targetClassroomId || null,
      targetTeacherId: d.targetTeacherId || null,
      priority: d.priority,
      publishAt: d.publishAt ? new Date(d.publishAt) : new Date(),
      expiresAt: d.expiresAt ? new Date(d.expiresAt) : null,
      isPublished: d.isPublished,
    },
  });

  await logActivity({
    actorId: admin.id,
    action: "ANNOUNCEMENT_CREATED",
    entityType: "Announcement",
    entityId: created.id,
    summary: `Menerbitkan pengumuman "${d.title}" (Target: ${d.targetType}).`,
  });

  revalidatePath("/admin/announcements");
  revalidatePath("/student/dashboard");
  revalidatePath("/teacher/dashboard");
  return { success: true };
}

export async function deleteAnnouncementByAdminAction(
  id: string
): Promise<ActionResult> {
  const { user: admin } = await requireSuperAdmin();
  await prisma.announcement.delete({ where: { id } });
  await logActivity({
    actorId: admin.id,
    action: "ANNOUNCEMENT_DELETED",
    entityType: "Announcement",
    entityId: id,
    summary: `Menghapus pengumuman (${id}).`,
  });
  revalidatePath("/admin/announcements");
  return { success: true };
}

export async function updateSchoolSettingsAction(input: {
  schoolName: string;
  schoolAddress?: string;
  schoolPhone?: string;
  schoolEmail?: string;
  passingGrade: number;
  latePenaltyDefault: number;
  retentionDays: number;
  gradingWeights: Record<string, number>;
}): Promise<ActionResult> {
  const { user: admin } = await requireSuperAdmin();

  await prisma.schoolSetting.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      ...input,
    },
    update: input,
  });

  await logActivity({
    actorId: admin.id,
    action: "SCHOOL_SETTINGS_UPDATED",
    entityType: "SchoolSetting",
    entityId: "default",
    summary: `Memperbarui konfigurasi sekolah (${input.schoolName}).`,
  });

  revalidatePath("/admin/settings");
  return { success: true };
}
