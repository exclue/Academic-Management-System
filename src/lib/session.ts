import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import type { UserRole } from "@/generated/prisma/client";

export async function getCurrentSession() {
  const reqHeaders = await headers();
  const session = await auth.api.getSession({ headers: reqHeaders });

  if (!session?.user?.id) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      image: true,
      role: true,
      accountStatus: true,
      mustChangePassword: true,
      deletedAt: true,
      createdAt: true,
      studentProfile: {
        select: {
          id: true,
          nis: true,
          nisn: true,
          majorId: true,
          gradeLevelId: true,
          classroomId: true,
          cohortYear: true,
          status: true,
          major: { select: { id: true, code: true, name: true } },
          gradeLevel: { select: { id: true, code: true, name: true } },
          classroom: { select: { id: true, name: true } },
        },
      },
      teacherProfile: {
        select: {
          id: true,
          nip: true,
          nuptk: true,
          phone: true,
          lastEducation: true,
          yearsExperience: true,
          specialtySubjects: true,
        },
      },
    },
  });

  if (!user || user.deletedAt || user.accountStatus !== "ACTIVE") {
    return null;
  }

  return {
    session: session.session,
    user,
  };
}

export function getHomePathForRole(role: UserRole): string {
  if (role === "SUPER_ADMIN") return "/admin/dashboard";
  if (role === "TEACHER") return "/teacher/dashboard";
  return "/student/dashboard";
}

export async function requireAuth(options?: { allowPasswordChangePage?: boolean }) {
  const current = await getCurrentSession();
  if (!current) {
    redirect("/login");
  }
  if (current.user.mustChangePassword && !options?.allowPasswordChangePage) {
    redirect("/change-password");
  }
  return current;
}

export async function requireStudent() {
  const current = await requireAuth();
  if (current.user.role !== "STUDENT" || !current.user.studentProfile) {
    redirect(getHomePathForRole(current.user.role));
  }
  return {
    ...current,
    student: current.user.studentProfile,
  };
}

export async function requireTeacher() {
  const current = await requireAuth();
  if (current.user.role !== "TEACHER" || !current.user.teacherProfile) {
    redirect(getHomePathForRole(current.user.role));
  }
  return {
    ...current,
    teacher: current.user.teacherProfile,
  };
}

export async function requireSuperAdmin() {
  const current = await requireAuth();
  if (current.user.role !== "SUPER_ADMIN") {
    redirect(getHomePathForRole(current.user.role));
  }
  return current;
}

export async function getApiSession(requiredRole?: UserRole) {
  const current = await getCurrentSession();
  if (!current) {
    return { error: "Unauthorized", status: 401 as const, user: null };
  }
  if (current.user.mustChangePassword) {
    return {
      error: "Password change required before accessing resources",
      status: 403 as const,
      user: null,
    };
  }
  if (requiredRole && current.user.role !== requiredRole) {
    return { error: "Forbidden", status: 403 as const, user: null };
  }
  return { error: null, status: 200 as const, user: current.user };
}
