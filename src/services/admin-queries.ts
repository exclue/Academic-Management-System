import "server-only";
import { format, startOfMonth, subMonths } from "date-fns";
import { prisma } from "@/lib/db";

export async function getSuperAdminDashboardData() {
  const [
    activeStudents,
    activeTeachers,
    pendingTeachers,
    totalClassrooms,
    totalSubjects,
    totalMajors,
    totalAssignments,
    submissions,
    grades,
    rooms,
    activeSchedulesCount,
    recentLogs,
    majors,
    gradeLevels,
  ] = await Promise.all([
    prisma.student.count({ where: { status: "ACTIVE", user: { deletedAt: null } } }),
    prisma.user.count({
      where: { role: "TEACHER", accountStatus: "ACTIVE", deletedAt: null },
    }),
    prisma.teacherRegistration.count({ where: { status: "PENDING" } }),
    prisma.classroom.count({
      where: { isActive: true, academicYear: { isCurrent: true } },
    }),
    prisma.subject.count({ where: { isActive: true } }),
    prisma.major.count({ where: { isActive: true } }),
    prisma.assignment.count({ where: { status: "PUBLISHED" } }),
    prisma.submission.findMany({
      select: { status: true, isLate: true, submittedAt: true },
    }),
    prisma.grade.findMany({
      select: {
        finalScore: true,
        gradedAt: true,
        student: {
          select: {
            majorId: true,
            gradeLevelId: true,
          },
        },
      },
    }),
    prisma.schoolRoom.findMany({ select: { status: true } }),
    prisma.roomSchedule.count({
      where: {
        status: "ACTIVE",
        semester: { isCurrent: true },
        classroom: { isActive: true, academicYear: { isCurrent: true } },
      },
    }),
    prisma.activityLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      include: { actor: { select: { name: true, role: true } } },
    }),
    prisma.major.findMany({ orderBy: { code: "asc" } }),
    prisma.gradeLevel.findMany({ orderBy: { order: "asc" } }),
  ]);

  const submittedCount = submissions.filter(
    (s) => s.status !== "NOT_STARTED" && s.status !== "MISSING"
  ).length;
  const submissionRate =
    submissions.length > 0
      ? Math.round((submittedCount / submissions.length) * 100)
      : 0;

  const schoolAverage =
    grades.length > 0
      ? Number(
          (
            grades.reduce((sum, g) => sum + g.finalScore, 0) / grades.length
          ).toFixed(1)
        )
      : 0;

  const availableRooms = rooms.filter((r) => r.status === "AVAILABLE").length;

  // Performance by Major
  const majorPerformance = majors.map((m) => {
    const mGrades = grades.filter((g) => g.student.majorId === m.id);
    const avg =
      mGrades.length > 0
        ? Number(
            (
              mGrades.reduce((s, g) => s + g.finalScore, 0) / mGrades.length
            ).toFixed(1)
          )
        : 0;
    return { name: m.code, average: avg, count: mGrades.length };
  });

  // Performance by Grade Level
  const gradePerformance = gradeLevels.map((gl) => {
    const gGrades = grades.filter((g) => g.student.gradeLevelId === gl.id);
    const avg =
      gGrades.length > 0
        ? Number(
            (
              gGrades.reduce((s, g) => s + g.finalScore, 0) / gGrades.length
            ).toFixed(1)
          )
        : 0;
    return { name: gl.code, average: avg, count: gGrades.length };
  });

  // Monthly activity & grade trend (last 6 months)
  const now = new Date();
  const monthlyTrend = Array.from({ length: 6 }, (_, i) => {
    const mDate = startOfMonth(subMonths(now, 5 - i));
    const key = format(mDate, "yyyy-MM");
    const mGrades = grades.filter(
      (g) => format(g.gradedAt, "yyyy-MM") === key
    );
    const mSubs = submissions.filter(
      (s) => s.submittedAt && format(s.submittedAt, "yyyy-MM") === key
    );
    return {
      month: format(mDate, "MMM yyyy"),
      avgScore:
        mGrades.length > 0
          ? Number(
              (
                mGrades.reduce((s, g) => s + g.finalScore, 0) / mGrades.length
              ).toFixed(1)
            )
          : 0,
      submissions: mSubs.length,
    };
  });

  return {
    kpis: {
      activeStudents,
      activeTeachers,
      pendingTeachers,
      totalClassrooms,
      totalSubjects,
      totalMajors,
      totalAssignments,
      submissionRate,
      schoolAverage,
      totalRooms: rooms.length,
      availableRooms,
      activeSchedulesCount,
    },
    majorPerformance,
    gradePerformance,
    monthlyTrend,
    recentLogs,
  };
}
