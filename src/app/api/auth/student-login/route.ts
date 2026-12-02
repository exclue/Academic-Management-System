import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  clearRateLimit,
  consumePersistentRateLimit,
  formatRetryDuration,
  isRateLimitBlocked,
} from "@/lib/rate-limit";

const studentLoginBodySchema = z.object({
  nis: z.string().trim().min(2, "Masukkan NIS Anda"),
  password: z.string().min(1, "Password wajib diisi"),
  rememberMe: z.boolean().optional(),
});

export async function POST(req: Request) {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const json = await req.json();
    const parsed = studentLoginBodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data login tidak valid" },
        { status: 400 }
      );
    }

    const { nis, password, rememberMe } = parsed.data;
    const failKey = `login-fail:student:${nis}:${ip}`;
    const lock = await isRateLimitBlocked(failKey);
    if (lock.blocked) {
      return NextResponse.json(
        {
          error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${formatRetryDuration(lock.retryAfterSeconds)}.`,
        },
        { status: 429 }
      );
    }

    const student = await prisma.student.findUnique({
      where: { nis },
      include: {
        user: {
          select: {
            email: true,
            role: true,
            accountStatus: true,
            deletedAt: true,
            mustChangePassword: true,
          },
        },
      },
    });

    if (!student || student.user.deletedAt || student.user.role !== "STUDENT") {
      await consumePersistentRateLimit({
        key: failKey,
        maxAttempts: 4, // 5th attempt triggers 2-minute cooldown
        windowMs: 5 * 60_000,
        blockDurationMs: 2 * 60_000,
      });
      return NextResponse.json(
        { error: "NIS atau password tidak sesuai" },
        { status: 401 }
      );
    }

    if (student.user.accountStatus !== "ACTIVE") {
      return NextResponse.json(
        {
          error:
            "Akun siswa sedang nonaktif. Hubungi Super Admin sekolah.",
        },
        { status: 403 }
      );
    }

    const authResponse = await auth.api.signInEmail({
      body: {
        email: student.user.email,
        password,
        rememberMe: rememberMe ?? true,
      },
      headers: await headers(),
      asResponse: true,
    });

    if (!authResponse.ok) {
      const rl = await consumePersistentRateLimit({
        key: failKey,
        maxAttempts: 4,
        windowMs: 5 * 60_000,
        blockDurationMs: 2 * 60_000,
      });
      if (!rl.allowed) {
        return NextResponse.json(
          {
            error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${formatRetryDuration(rl.retryAfterSeconds)}.`,
          },
          { status: 429 }
        );
      }
      return NextResponse.json(
        { error: "NIS atau password tidak sesuai" },
        { status: authResponse.status }
      );
    }

    await clearRateLimit(failKey);
    return authResponse;
  } catch (err) {
    console.error("[Student NIS Login Error]", err);
    return NextResponse.json(
      { error: "Gagal memverifikasi login siswa" },
      { status: 500 }
    );
  }
}
