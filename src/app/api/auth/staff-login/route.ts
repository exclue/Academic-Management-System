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

const staffLoginSchema = z.object({
  email: z.string().trim().email("Masukkan alamat email yang valid"),
  password: z.string().min(1, "Password wajib diisi"),
  rememberMe: z.boolean().optional(),
});

export async function POST(req: Request) {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const json = await req.json();
    const parsed = staffLoginSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data login tidak valid" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const dbUser = await prisma.user.findUnique({
      where: { email },
      select: { role: true },
    });

    // Exempt SUPER_ADMIN from login rate limiting / lockout as requested
    const isSuperAdmin = dbUser?.role === "SUPER_ADMIN";
    const failKey = `login-fail:staff:${email}:${ip}`;

    if (!isSuperAdmin) {
      const lock = await isRateLimitBlocked(failKey);
      if (lock.blocked) {
        return NextResponse.json(
          {
            error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${formatRetryDuration(lock.retryAfterSeconds)}.`,
          },
          { status: 429 }
        );
      }
    }

    const authResponse = await auth.api.signInEmail({
      body: {
        email,
        password: parsed.data.password,
        rememberMe: parsed.data.rememberMe ?? true,
      },
      headers: await headers(),
      asResponse: true,
    });

    if (!authResponse.ok) {
      if (!isSuperAdmin) {
        const rl = await consumePersistentRateLimit({
          key: failKey,
          maxAttempts: 4, // 5th failed attempt locks for 2 minutes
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
      }
      const errBody = (await authResponse.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
      };
      return NextResponse.json(
        {
          error:
            errBody.message ||
            errBody.error ||
            "Email atau password tidak sesuai",
        },
        { status: authResponse.status }
      );
    }

    if (!isSuperAdmin) {
      await clearRateLimit(failKey);
    }
    return authResponse;
  } catch (err) {
    console.error("[Staff Login Error]", err);
    return NextResponse.json(
      { error: "Gagal memverifikasi login" },
      { status: 500 }
    );
  }
}
