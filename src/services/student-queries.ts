import "server-only";
import { format } from "date-fns";
import { prisma } from "@/lib/db";

export function resolveEffectiveSubmissionStatus(params: {
  submissionStatus?: string | null;
  dueDate: Date;
  now?: Date;
}) {
  const now = params.now ?? new Date();
  if (!params.submissionStatus || params.submissionStatus === "NOT_STARTED") {
    return now > params.dueDate ? "MISSING" : "NOT_STARTED";
  }
  if (params.submissionStatus === "IN_PROGRESS" && now > params.dueDate) {
    return "MISSING";
  }
  return params.submissionStatus;
}

export async function getStudentTargetedAnnouncements(student: {
  majorId: string;
  gradeLevelId: string;
  classroomId: string | null;
}) {
  const now = new Date();
  return prisma.announcement.findMany({
    where: {
      isPublished: true,
      publishAt: { lte: now },
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      AND: [
        {
          OR: [
            { targetType: "ALL_SCHOOL" },
            { targetType: "ALL_STUDENTS" },
            { targetType: "MAJOR", targetMajorId: student.majorId },
            {
              targetType: "GRADE_LEVEL",
              targetGradeLevelId: student.gradeLevelId,
            },
            ...(student.classroomId
              ? [
                  {
                    targetType: "CLASSROOM" as const,
                    targetClassroomId: student.classroomId,
                  },
                ]
              : []),
          ],
        },
      ],
    },
    orderBy: [{ priority: "desc" }, { publishAt: "desc" }],
    take: 5,
    include: { createdBy: { select: { name: true } } },
  });
}

export async function getStudentAssignmentsList(
  studentId: string,
  classroomId: string | null
) {
  if (!classroomId) return [];

  const [assignments, validTeachings] = await Promise.all([
    prisma.assignment.findMany({
      where: {
        status: "PUBLISHED",
        classes: { some: { classroomId } },
      },
      include: {
        subject: { select: { id: true, name: true, code: true } },
        teacher: { include: { user: { select: { name: true } } } },
        semester: {
          select: {
            id: true,
            name: true,
            academicYear: { select: { name: true } },
          },
        },
        attachments: true,
        submissions: {
          where: { studentId },
          include: {
            files: true,
            grade: true,
          },
        },
      },
      orderBy: { dueDate: "asc" },
    }),
    prisma.teacherAssignment.findMany({
      where: {
        classroomId,
        isActive: true,
        academicYear: { isCurrent: true },
      },
      select: { teacherId: true, subjectId: true },
    }),
  ]);

  const validPairs = new Set(
    validTeachings.map((t) => `${t.teacherId}:${t.subjectId}`)
  );

  const now = new Date();

  return assignments
    .filter((a) => validPairs.has(`${a.teacherId}:${a.subjectId}`))
    .map((a) => {
      const sub = a.submissions[0] ?? null;
      const effectiveStatus = resolveEffectiveSubmissionStatus({
        submissionStatus: sub?.status,
        dueDate: a.dueDate,
        now,
      });

      return {
        ...a,
        submission: sub,
        effectiveStatus,
      };
    });
}

export async function getStudentDashboardData(student: {
  id: string;
  userId: string;
  majorId: string;
  gradeLevelId: string;
  classroomId: string | null;
}) {
  const currentSemester = await prisma.semester.findFirst({
    where: { isCurrent: true },
    select: { id: true },
  });

  const [assignments, grades, announcements, notifications, schedules] =
    await Promise.all([
      getStudentAssignmentsList(student.id, student.classroomId),
      prisma.grade.findMany({
        where: { studentId: student.id },
        include: {
          assignment: { select: { maxScore: true, weight: true, title: true } },
          subject: { select: { name: true } },
        },
        orderBy: { gradedAt: "desc" },
      }),
      getStudentTargetedAnnouncements(student),
      prisma.notification.findMany({
        where: { userId: student.userId },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      student.classroomId
        ? prisma.roomSchedule.findMany({
            where: {
              classroomId: student.classroomId,
              status: "ACTIVE",
              ...(currentSemester ? { semesterId: currentSemester.id } : {}),
            },
            include: {
              room: { select: { name: true, floor: true } },
              subject: { select: { name: true } },
              teacher: { include: { user: { select: { name: true } } } },
            },
            orderBy: [{ dayOfWeek: "asc" }, { startMinutes: "asc" }],
          })
        : Promise.resolve([]),
    ]);

  const totalAssignments = assignments.length;
  const submittedCount = assignments.filter((a) =>
    ["SUBMITTED", "LATE_SUBMITTED", "GRADED"].includes(a.effectiveStatus)
  ).length;
  const pendingCount = assignments.filter((a) =>
    ["NOT_STARTED", "IN_PROGRESS", "REVISION_REQUESTED"].includes(
      a.effectiveStatus
    )
  ).length;
  const lateOrMissingCount = assignments.filter((a) =>
    ["LATE_SUBMITTED", "MISSING"].includes(a.effectiveStatus)
  ).length;

  // Fair weighted academic average normalized to 100
  let wSum = 0;
  let wTotal = 0;
  for (const g of grades) {
    const maxScore = g.assignment?.maxScore ?? g.assignmentMaxScore ?? 100;
    const weight = g.assignment?.weight ?? g.assignmentWeight ?? 1.0;
    const norm = (g.finalScore / (maxScore || 100)) * 100;
    wSum += norm * weight;
    wTotal += weight;
  }
  const academicAverage = wTotal > 0 ? Number((wSum / wTotal).toFixed(1)) : null;

  const upcomingDeadlines = assignments
    .filter(
      (a) =>
        a.dueDate > new Date() &&
        !["SUBMITTED", "LATE_SUBMITTED", "GRADED"].includes(a.effectiveStatus)
    )
    .slice(0, 5);

  return {
    summary: {
      totalAssignments,
      submittedCount,
      pendingCount,
      lateOrMissingCount,
      academicAverage,
    },
    upcomingDeadlines,
    recentGrades: grades.slice(0, 5),
    announcements,
    notifications,
    schedules,
  };
}

export async function getStudentGradebookData(
  studentId: string,
  classroomId: string | null
) {
  const [taughtSubjects, allStudentGrades, semesters] = await Promise.all([
    classroomId
      ? prisma.teacherAssignment.findMany({
          where: {
            classroomId,
            isActive: true,
            academicYear: { isCurrent: true },
          },
          include: {
            subject: {
              select: { id: true, code: true, name: true, defaultWeight: true },
            },
            teacher: { include: { user: { select: { name: true } } } },
          },
        })
      : [],
    prisma.grade.findMany({
      where: { studentId },
      include: {
        subject: { select: { id: true, code: true, name: true, defaultWeight: true } },
        assignment: {
          select: {
            id: true,
            title: true,
            maxScore: true,
            weight: true,
            assignmentType: true,
          },
        },
        semester: {
          include: { academicYear: { select: { id: true, name: true } } },
        },
      },
      orderBy: { gradedAt: "asc" },
    }),
    prisma.semester.findMany({
      orderBy: [{ academicYear: { startDate: "desc" } }, { number: "asc" }],
      include: { academicYear: { select: { name: true } } },
    }),
  ]);

  const validTeacherSubjectSet = new Set(
    taughtSubjects.map((ta) => `${ta.teacherId}:${ta.subject.id}`)
  );

  const filteredGrades = allStudentGrades.filter((g) => {
    // Preserve grades whose teacher/assignment was deleted (detached snapshot)
    if (!g.assignmentId || !g.gradedById) return true;
    // Otherwise ensure the grading teacher actually teaches this subject in this student's classroom
    if (validTeacherSubjectSet.size > 0 && classroomId) {
      return validTeacherSubjectSet.has(`${g.gradedById}:${g.subjectId}`);
    }
    return true;
  });

  return { taughtSubjects, allStudentGrades: filteredGrades, semesters };
}

export async function getStudentAnalyticsData(
  studentId: string,
  classroomId: string | null
) {
  const [assignments, grades] = await Promise.all([
    getStudentAssignmentsList(studentId, classroomId),
    prisma.grade.findMany({
      where: { studentId },
      include: {
        subject: { select: { id: true, name: true } },
        assignment: { select: { title: true, maxScore: true, weight: true } },
      },
      orderBy: { gradedAt: "asc" },
    }),
  ]);

  const total = assignments.length;
  const completed = assignments.filter((a) =>
    ["SUBMITTED", "LATE_SUBMITTED", "GRADED"].includes(a.effectiveStatus)
  ).length;
  const onTime = assignments.filter(
    (a) =>
      ["SUBMITTED", "GRADED"].includes(a.effectiveStatus) &&
      !a.submission?.isLate
  ).length;
  const late = assignments.filter(
    (a) => a.submission?.isLate || a.effectiveStatus === "LATE_SUBMITTED"
  ).length;
  const missing = assignments.filter(
    (a) => a.effectiveStatus === "MISSING"
  ).length;

  const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;
  const onTimeRate = completed > 0 ? Math.round((onTime / completed) * 100) : 0;

  let wSum = 0;
  let wTotal = 0;
  for (const g of grades) {
    const maxScore = g.assignment?.maxScore ?? g.assignmentMaxScore ?? 100;
    const weight = g.assignment?.weight ?? g.assignmentWeight ?? 1.0;
    const norm = (g.finalScore / (maxScore || 100)) * 100;
    wSum += norm * weight;
    wTotal += weight;
  }
  const academicAverage = wTotal > 0 ? Number((wSum / wTotal).toFixed(1)) : 0;

  // Grade progress over time (line chart)
  const gradeProgress = grades.map((g) => {
    const maxScore = g.assignment?.maxScore ?? g.assignmentMaxScore ?? 100;
    return {
      date: format(g.gradedAt, "dd MMM"),
      title: g.assignment?.title ?? g.assignmentTitle ?? "Tugas (Guru Dihapus)",
      score: Number(((g.finalScore / (maxScore || 100)) * 100).toFixed(1)),
    };
  });

  // Subject comparison (bar chart)
  const subjMap = new Map<
    string,
    { name: string; wSum: number; wTotal: number; count: number }
  >();
  for (const g of grades) {
    const maxScore = g.assignment?.maxScore ?? g.assignmentMaxScore ?? 100;
    const weight = g.assignment?.weight ?? g.assignmentWeight ?? 1.0;
    const cur = subjMap.get(g.subjectId) ?? {
      name: g.subject.name,
      wSum: 0,
      wTotal: 0,
      count: 0,
    };
    const norm = (g.finalScore / (maxScore || 100)) * 100;
    cur.wSum += norm * weight;
    cur.wTotal += weight;
    cur.count += 1;
    subjMap.set(g.subjectId, cur);
  }
  const subjectComparison = Array.from(subjMap.values()).map((s) => ({
    subject: s.name,
    average: Number((s.wSum / s.wTotal).toFixed(1)),
    count: s.count,
  }));

  // Submission habit breakdown
  const habitBreakdown = [
    { label: "Tepat Waktu", count: onTime },
    { label: "Terlambat", count: late },
    { label: "Belum / Missing", count: missing + (total - completed - missing) },
  ];

  // Strictly data-backed Academic Insights (never fabricated!)
  const insights: string[] = [];
  if (total > 0) {
    insights.push(
      `Anda telah menyelesaikan ${completed} dari ${total} tugas (${completionRate}%), dengan tingkat ketepatan waktu ${onTimeRate}%.`
    );
  }
  if (missing > 0) {
    insights.push(
      `Terdapat ${missing} tugas berstatus Missing yang melewati tenggat waktu.`
    );
  }
  if (subjectComparison.length >= 2) {
    const sorted = [...subjectComparison].sort(
      (a, b) => b.average - a.average
    );
    insights.push(
      `Performa tertinggi Anda saat ini pada ${sorted[0]!.subject} (rata-rata ${sorted[0]!.average}), sedangkan ${sorted[sorted.length - 1]!.subject} (${sorted[sorted.length - 1]!.average}) perlu perhatian lebih.`
    );
  } else if (grades.length > 0) {
    insights.push(
      `Rata-rata akademik keseluruhan Anda saat ini adalah ${academicAverage} berdasarkan ${grades.length} penilaian.`
    );
  }
  if (insights.length === 0) {
    insights.push(
      "Belum tersedia cukup data tugas dan penilaian untuk menyusun ringkasan analitik."
    );
  }

  return {
    metrics: {
      total,
      completed,
      onTime,
      late,
      missing,
      completionRate,
      onTimeRate,
      academicAverage,
      gradedCount: grades.length,
    },
    gradeProgress,
    subjectComparison,
    habitBreakdown,
    insights,
  };
}
