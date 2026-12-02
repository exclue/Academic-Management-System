import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  consumePersistentRateLimit,
  formatRetryDuration,
} from "@/lib/rate-limit";

const teacherForgotSchema = z.object({
  email: z.string().trim().email("Masukkan alamat email guru yang valid"),
});

export async function POST(req: Request) {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const body = await req.json();
    const parsed = teacherForgotSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Email tidak valid" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();

    const rate = await consumePersistentRateLimit({
      key: `forgot-pass:${ip}:${email}`,
      maxAttempts: 4,
      windowMs: 5 * 60_000,
      blockDurationMs: 3 * 60_000,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Terlalu banyak permintaan reset password. Coba lagi dalam ${formatRetryDuration(rate.retryAfterSeconds)}.`,
        },
        { status: 429 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        teacherProfile: {
          select: { id: true, nip: true },
        },
      },
    });

    if (!user || user.deletedAt || user.role !== "TEACHER" || !user.teacherProfile) {
      return NextResponse.json(
        {
          error:
            "Akun dengan email tersebut tidak terdaftar dalam data guru aktif sekolah. Jika Anda siswa, hubungi Super Admin untuk mereset password ke Student123!.",
        },
        { status: 404 }
      );
    }

    if (user.accountStatus !== "ACTIVE") {
      return NextResponse.json(
        {
          error:
            "Akun guru Anda belum aktif atau sedang dinonaktifkan. Hubungi Super Admin sekolah.",
        },
        { status: 403 }
      );
    }

    await auth.api.requestPasswordReset({
      body: {
        email,
        redirectTo: "/reset-password",
      },
      headers: await headers(),
    });

    return NextResponse.json({
      success: true,
      teacherName: user.name,
      message: `Akun guru (${user.name}) teridentifikasi di data guru. Tautan reset password telah dikirim ke email Anda. Anda juga dapat menghubungi Super Admin untuk reset cepat menjadi Teacher123!.`,
    });
  } catch (err) {
    console.error("[Teacher Forgot Password Error]", err);
    return NextResponse.json(
      { error: "Gagal memproses permintaan reset password guru" },
      { status: 500 }
    );
  }
}
