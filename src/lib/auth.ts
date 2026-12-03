import { betterAuth, APIError } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { prisma } from "@/lib/db";
import { sendEmail } from "@/lib/email";

export const auth = betterAuth({
  appName: "Academic Management System",
  baseURL:
    process.env.BETTER_AUTH_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    "https://academic-management-system-5r7a.vercel.app",
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: [
  "https://academic-management-system-5r7a.vercel.app",
  "http://localhost:3000"
  ],
  database: prismaAdapter(prisma, {
    provider: "postgresql",
    
  }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true, // Public sign-up goes strictly through /api/teacher-register (Pending Teacher only)
    minPasswordLength: 8,
    maxPasswordLength: 128,
    revokeSessionsOnPasswordReset: true,
    async sendResetPassword({ user, url }) {
      await sendEmail({
        to: user.email,
        subject: "Reset Password — Academic Management System",
        text: `Halo ${user.name},\n\nKlik tautan berikut untuk mereset password akun Anda:\n${url}\n\nAbaikan pesan ini jika Anda tidak meminta reset password.`,
        html: `
          <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto; color: #292B2A;">
            <h2 style="color: #4D6B57;">Reset Password Akun Sekolah</h2>
            <p>Halo ${user.name},</p>
            <p>Klik tombol di bawah untuk membuat password baru:</p>
            <p style="margin: 24px 0;">
              <a href="${url}" style="background: #4D6B57; color: #FCFBF8; padding: 12px 20px; border-radius: 8px; text-decoration: none; display: inline-block; font-weight: 600;">
                Reset Password
              </a>
            </p>
            <p style="font-size: 13px; color: #85847E;">${url}</p>
          </div>
        `,
      });
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "TEACHER",
        input: false,
      },
      accountStatus: {
        type: "string",
        required: false,
        defaultValue: "PENDING",
        input: false,
      },
      mustChangePassword: {
        type: "boolean",
        required: false,
        defaultValue: false,
        input: false,
      },
    },
  },
  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          const dbUser = await prisma.user.findUnique({
            where: { id: session.userId },
            select: { accountStatus: true, deletedAt: true },
          });

          if (!dbUser || dbUser.deletedAt) {
            throw new APIError("FORBIDDEN", {
              message: "Akun tidak ditemukan atau telah dihapus.",
            });
          }

          if (dbUser.accountStatus === "PENDING") {
            throw new APIError("FORBIDDEN", {
              message:
                "Pendaftaran guru Anda masih berstatus Pending dan menunggu persetujuan Super Admin.",
            });
          }

          if (dbUser.accountStatus === "REJECTED") {
            throw new APIError("FORBIDDEN", {
              message:
                "Pendaftaran akun guru Anda ditolak oleh Super Admin. Hubungi pihak sekolah untuk informasi lanjut.",
            });
          }

          if (dbUser.accountStatus !== "ACTIVE") {
            throw new APIError("FORBIDDEN", {
              message:
                "Akun Anda saat ini nonaktif. Hubungi administrator sekolah.",
            });
          }

          return { data: session };
        },
      },
    },
  },
  plugins: [nextCookies()],
});

export type Auth = typeof auth;
