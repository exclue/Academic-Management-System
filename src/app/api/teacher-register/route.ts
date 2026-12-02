import { NextResponse } from "next/server";
import { hashPassword } from "better-auth/crypto";
import { prisma } from "@/lib/db";
import { teacherRegisterSchema } from "@/schemas";
import {
  consumePersistentRateLimit,
  formatRetryDuration,
} from "@/lib/rate-limit";
import { logActivity } from "@/lib/audit";

export async function POST(request: Request) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const limit = await consumePersistentRateLimit({
    key: `teacher-register:${ip}`,
    maxAttempts: 4,
    windowMs: 10 * 60_000,
    blockDurationMs: 4 * 60_000,
  });
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Terlalu banyak percobaan pendaftaran. Coba lagi dalam ${formatRetryDuration(limit.retryAfterSeconds)}.`,
      },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const parsed = teacherRegisterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data pendaftaran tidak valid" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const normalizedEmail = d.email.toLowerCase();
    const cleanNip = d.nipOrNuptk?.trim() || null;

    const existing = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    if (existing) {
      return NextResponse.json(
        { error: "Email sudah terdaftar dalam sistem." },
        { status: 409 }
      );
    }

    if (cleanNip) {
      const [dupTeacher, dupReg] = await Promise.all([
        prisma.teacher.findFirst({
          where: { OR: [{ nip: cleanNip }, { nuptk: cleanNip }] },
          select: { id: true },
        }),
        prisma.teacherRegistration.findFirst({
          where: {
            nipOrNuptk: cleanNip,
            status: { in: ["PENDING", "VERIFIED"] },
          },
          select: { id: true },
        }),
      ]);
      if (dupTeacher || dupReg) {
        return NextResponse.json(
          { error: "NIP atau NUPTK ini sudah digunakan oleh guru lain." },
          { status: 409 }
        );
      }
    }

    const hashed = await hashPassword(d.password);

    const createdUser = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: d.name,
          email: normalizedEmail,
          emailVerified: false,
          role: "TEACHER",
          accountStatus: "PENDING",
          mustChangePassword: false,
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

      await tx.teacherRegistration.create({
        data: {
          userId: user.id,
          nipOrNuptk: d.nipOrNuptk || null,
          requestedSubjects: d.requestedSubjects,
          lastEducation: d.lastEducation,
          phone: d.phone || null,
          notes: d.notes || null,
          status: "PENDING",
        },
      });

      return user;
    });

    await logActivity({
      actorId: createdUser.id,
      action: "TEACHER_REGISTRATION_SUBMITTED",
      entityType: "TeacherRegistration",
      entityId: createdUser.id,
      summary: `Pendaftaran guru baru oleh ${d.name} (${normalizedEmail}) berstatus Pending.`,
    });

    return NextResponse.json({
      success: true,
      message:
        "Pendaftaran guru berhasil dikirim. Akun Anda berstatus Pending hingga disetujui Super Admin.",
    });
  } catch (error) {
    console.error("[Teacher Register Error]", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memproses pendaftaran." },
      { status: 500 }
    );
  }
}
