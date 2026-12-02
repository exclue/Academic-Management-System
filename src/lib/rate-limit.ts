import "server-only";
import { prisma } from "@/lib/db";

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, RateLimitEntry>();

/**
 * Lightweight per-instance fallback rate limiter.
 */
export function checkRateLimit(
  key: string,
  maxRequests = 20,
  windowMs = 60_000
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

export function formatRetryDuration(seconds: number): string {
  const safe = Math.max(1, Math.ceil(seconds));
  if (safe < 60) return `${safe} detik`;
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return rem > 0 ? `${mins} menit ${rem} detik` : `${mins} menit`;
}

/**
 * Persistent PostgreSQL-backed rate limiter (safe across Vercel serverless instances).
 */
export async function consumePersistentRateLimit(params: {
  key: string;
  maxAttempts: number;
  windowMs: number;
  blockDurationMs: number;
}): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const now = new Date();
  const existing = await prisma.rateLimitRecord.findUnique({
    where: { key: params.key },
  });

  if (existing?.blockedUntil && existing.blockedUntil > now) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((existing.blockedUntil.getTime() - now.getTime()) / 1000)
    );
    return { allowed: false, retryAfterSeconds };
  }

  const windowExpired =
    !existing || now.getTime() - existing.windowStart.getTime() > params.windowMs;

  if (windowExpired) {
    await prisma.rateLimitRecord.upsert({
      where: { key: params.key },
      create: {
        key: params.key,
        count: 1,
        windowStart: now,
        blockedUntil: null,
      },
      update: {
        count: 1,
        windowStart: now,
        blockedUntil: null,
      },
    });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  const nextCount = existing.count + 1;
  if (nextCount > params.maxAttempts) {
    const blockedUntil = new Date(now.getTime() + params.blockDurationMs);
    await prisma.rateLimitRecord.update({
      where: { key: params.key },
      data: { count: nextCount, blockedUntil },
    });
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil(params.blockDurationMs / 1000),
    };
  }

  await prisma.rateLimitRecord.update({
    where: { key: params.key },
    data: { count: nextCount },
  });

  return { allowed: true, retryAfterSeconds: 0 };
}

export async function isRateLimitBlocked(
  key: string
): Promise<{ blocked: boolean; retryAfterSeconds: number }> {
  const existing = await prisma.rateLimitRecord.findUnique({
    where: { key },
    select: { blockedUntil: true },
  });
  const now = new Date();
  if (existing?.blockedUntil && existing.blockedUntil > now) {
    return {
      blocked: true,
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((existing.blockedUntil.getTime() - now.getTime()) / 1000)
      ),
    };
  }
  return { blocked: false, retryAfterSeconds: 0 };
}

export async function clearRateLimit(key: string): Promise<void> {
  await prisma.rateLimitRecord
    .deleteMany({ where: { key } })
    .catch(() => {});
}
