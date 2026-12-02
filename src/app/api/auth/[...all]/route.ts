import { NextRequest } from "next/server";
import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  consumePersistentRateLimit,
  formatRetryDuration,
} from "@/lib/rate-limit";

const handler = toNextJsHandler(auth);

export const GET = handler.GET;

export async function POST(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

  if (path.endsWith("/change-password")) {
    const rl = await consumePersistentRateLimit({
      key: `change-pass:${ip}`,
      maxAttempts: 5,
      windowMs: 5 * 60_000,
      blockDurationMs: 3 * 60_000,
    });
    if (!rl.allowed) {
      return Response.json(
        {
          message: `Terlalu banyak percobaan penggantian password. Coba lagi dalam ${formatRetryDuration(rl.retryAfterSeconds)}.`,
        },
        { status: 429 }
      );
    }
  } else if (path.endsWith("/sign-in/email")) {
    // Check body to exempt SUPER_ADMIN from rate limiting
    const cloned = req.clone();
    const json = (await cloned.json().catch(() => ({}))) as { email?: string };
    const email = json.email?.trim().toLowerCase() ?? "";
    const dbUser = email
      ? await prisma.user.findUnique({
          where: { email },
          select: { role: true },
        })
      : null;

    if (dbUser?.role !== "SUPER_ADMIN") {
      const rl = await consumePersistentRateLimit({
        key: `direct-signin:${ip}:${email}`,
        maxAttempts: 6,
        windowMs: 5 * 60_000,
        blockDurationMs: 2 * 60_000,
      });
      if (!rl.allowed) {
        return Response.json(
          {
            message: `Terlalu banyak percobaan login. Coba lagi dalam ${formatRetryDuration(rl.retryAfterSeconds)}.`,
          },
          { status: 429 }
        );
      }
    }
  }

  return handler.POST(req);
}
