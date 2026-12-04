import "server-only";
import { prisma } from "@/lib/db";

export async function getTeacherAssignmentsContext(teacherId: string) {
  const [teacherAssignments, semesters] = await Promise.all([
    prisma.teacherAssignment.findMany({
      where: {
        teacherId,
        isActive: true,
        academicYear: { isCurrent: true },
        classroom: { isActive: true },
      },
      include: {
        subject: { select: { id: true, code: true, name: true, isActive: true } },
        classroom: {
          select: {
            id: true,
            name: true,
            _count: { select: { students: true } },
          },
        },
        academicYear: { select: { id: true, name: true, isCurrent: true } },
      },
    }),
    prisma.semester.findMany({
      orderBy: [{ academicYear: { startDate: "desc" } }, { number: "asc" }],
      include: { academicYear: { select: { name: true, isCurrent: true } } },
    }),
  ]);

  return { teacherAssignments, semesters };
}

export async function getTeacherDashboardData(teacherId: string) {
  const [assignmentsContext, currentSemester] = await Promise.all([
    getTeacherAssignmentsContext(teacherId),
    prisma.semester.findFirst({ where: { isCurrent: true }, select: { id: true } }),
  ]);

  const taughtPairs = assignmentsContext.teacherAssignments.map((ta) => ({
    classroomId: ta.classroomId,
    subjectId: ta.subjectId,
    teacherId: null as string | null,
  }));

  const [
    activeAssignments,
    pendingSubmissions,
    recentSubmissions,
    allGrades,
    teachingSchedules,
  ] = await Promise.all([
    prisma.assignment.findMany({
      where: { teacherId, status: "PUBLISHED" },
      include: {
        subject: { select: { name: true } },
        classes: { include: { classroom: { select: { name: true } } } },
      },
      orderBy: { dueDate: "asc" },
      take: 6,
    }),
    prisma.submission.findMany({
      where: {
        assignment: { teacherId },
        status: { in: ["SUBMITTED", "LATE_SUBMITTED"] },
      },
      include: {
        student: { include: { user: { select: { name: true } } } },
        classroom: { select: { name: true } },
        assignment: { select: { id: true, title: true, maxScore: true } },
      },
      orderBy: { submittedAt: "asc" },
      take: 8,
    }),
    prisma.submission.findMany({
      where: {
        assignment: { teacherId },
        status: { not: "NOT_STARTED" },
      },
      include: {
        student: { include: { user: { select: { name: true } } } },
        classroom: { select: { name: true } },
        assignment: { select: { title: true } },
      },
      orderBy: { submittedAt: "desc" },
      take: 6,
    }),
    prisma.grade.findMany({
      where: { assignment: { teacherId } },
      include: {
        submission: { select: { classroom: { select: { name: true } } } },
      },
    }),
    prisma.roomSchedule.findMany({
      where: {
        status: "ACTIVE",
        ...(currentSemester ? { semesterId: currentSemester.id } : {}),
        classroom: { isActive: true, academicYear: { isCurrent: true } },
        OR: [{ teacherId }, ...taughtPairs],
      },
      include: {
        room: { select: { name: true, floor: true } },
        classroom: { select: { name: true } },
        subject: { select: { name: true } },
      },
      orderBy: [{ dayOfWeek: "asc" }, { startMinutes: "asc" }],
    }),
  ]);

  const uniqueClasses = new Map<
    string,
    { id: string; name: string; studentCount: number }
  >();
  const uniqueSubjects = new Map<string, { id: string; name: string }>();

  for (const ta of assignmentsContext.teacherAssignments) {
    uniqueClasses.set(ta.classroom.id, {
      id: ta.classroom.id,
      name: ta.classroom.name,
      studentCount: ta.classroom._count.students,
    });
    uniqueSubjects.set(ta.subject.id, {
      id: ta.subject.id,
      name: ta.subject.name,
    });
  }

  const totalStudents = Array.from(uniqueClasses.values()).reduce(
    (s, c) => s + c.studentCount,
    0
  );

  // Average grade by classroom
  const classScoreMap = new Map<string, number[]>();
  for (const g of allGrades) {
    const cname = g.submission?.classroom.name;
    if (!cname) continue;
    const list = classScoreMap.get(cname) ?? [];
    list.push(g.finalScore);
    classScoreMap.set(cname, list);
  }
  const classAverages = Array.from(classScoreMap.entries()).map(
    ([classroomName, scores]) => ({
      classroomName,
      average: Number(
        (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1)
      ),
    })
  );

  return {
    summary: {
      classesCount: uniqueClasses.size,
      subjectsCount: uniqueSubjects.size,
      totalStudents,
      activeAssignmentsCount: activeAssignments.length,
      pendingGradingCount: pendingSubmissions.length,
    },
    subjects: Array.from(uniqueSubjects.values()),
    activeAssignments,
    pendingSubmissions,
    recentSubmissions,
    classAverages,
    teachingSchedules,
  };
}

export async function getTeacherAnalyticsData(teacherId: string) {
  const [assignments, submissions, grades, teacherAssignments] =
    await Promise.all([
      prisma.assignment.findMany({
        where: { teacherId, status: "PUBLISHED" },
        include: {
          subject: { select: { name: true } },
          classes: { include: { classroom: { select: { id: true, name: true } } } },
          submissions: {
            select: { status: true, isLate: true, submittedAt: true },
          },
          grades: { select: { finalScore: true } },
        },
        orderBy: { dueDate: "asc" },
      }),
      prisma.submission.findMany({
        where: { assignment: { teacherId } },
        include: {
          student: {
            include: {
              user: { select: { name: true } },
              classroom: { select: { name: true } },
            },
          },
          grade: { select: { finalScore: true, gradedAt: true } },
        },
      }),
      prisma.grade.findMany({
        where: { assignment: { teacherId } },
        include: {
          student: { include: { user: { select: { name: true } } } },
          submission: { include: { classroom: { select: { name: true } } } },
        },
        orderBy: { gradedAt: "asc" },
      }),
      prisma.teacherAssignment.findMany({
        where: {
          teacherId,
          isActive: true,
          academicYear: { isCurrent: true },
          classroom: { isActive: true },
        },
        include: { classroom: { include: { _count: { select: { students: true } } } } },
      }),
    ]);

  // 1. Classroom Performance
  const classGradeBuckets = new Map<string, number[]>();
  for (const g of grades) {
    const cname = g.submission?.classroom.name;
    if (!cname) continue;
    const arr = classGradeBuckets.get(cname) ?? [];
    arr.push(g.finalScore);
    classGradeBuckets.set(cname, arr);
  }
  const classroomPerformance = Array.from(classGradeBuckets.entries()).map(
    ([name, scores]) => ({
      name,
      average: Number(
        (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1)
      ),
      highest: Math.max(...scores),
      lowest: Math.min(...scores),
      count: scores.length,
    })
  );

  // Grade distribution buckets
  const distribution = [
    { range: "90-100", count: grades.filter((g) => g.finalScore >= 90).length },
    {
      range: "80-89",
      count: grades.filter((g) => g.finalScore >= 80 && g.finalScore < 90).length,
    },
    {
      range: "70-79",
      count: grades.filter((g) => g.finalScore >= 70 && g.finalScore < 80).length,
    },
    { range: "<70", count: grades.filter((g) => g.finalScore < 70).length },
  ];

  // 2. Assignment Analytics
  const assignmentMetrics = assignments.map((a) => {
    const submitted = a.submissions.filter(
      (s) => s.status !== "NOT_STARTED" && s.status !== "MISSING"
    ).length;
    const late = a.submissions.filter((s) => s.isLate).length;
    const avgScore =
      a.grades.length > 0
        ? Number(
            (
              a.grades.reduce((s, g) => s + g.finalScore, 0) / a.grades.length
            ).toFixed(1)
          )
        : 0;
    return {
      id: a.id,
      title: a.title,
      subject: a.subject.name,
      submitted,
      late,
      avgScore,
    };
  });

  // 3. Student Performance (at-risk or high performers)
  const studentMap = new Map<
    string,
    { name: string; classroom: string; scores: number[]; lateCount: number }
  >();
  for (const s of submissions) {
    const entry = studentMap.get(s.studentId) ?? {
      name: s.student.user.name,
      classroom: s.student.classroom?.name ?? "—",
      scores: [],
      lateCount: 0,
    };
    if (s.isLate) entry.lateCount += 1;
    if (s.grade) entry.scores.push(s.grade.finalScore);
    studentMap.set(s.studentId, entry);
  }
  const studentSummaries = Array.from(studentMap.values()).map((st) => ({
    name: st.name,
    classroom: st.classroom,
    avgScore:
      st.scores.length > 0
        ? Number(
            (
              st.scores.reduce((a, b) => a + b, 0) / st.scores.length
            ).toFixed(1)
          )
        : null,
    gradedCount: st.scores.length,
    lateCount: st.lateCount,
  }));

  // 4. Teaching Activity
  const totalGiven = assignments.length;
  const totalGraded = grades.length;
  const pendingReview = submissions.filter(
    (s) => s.status === "SUBMITTED" || s.status === "LATE_SUBMITTED"
  ).length;

  let avgTurnaroundHours = 0;
  const turnaroundSamples = submissions
    .filter((s) => s.submittedAt && s.grade?.gradedAt)
    .map(
      (s) =>
        (s.grade!.gradedAt.getTime() - s.submittedAt!.getTime()) /
        (1000 * 60 * 60)
    );
  if (turnaroundSamples.length > 0) {
    avgTurnaroundHours = Number(
      (
        turnaroundSamples.reduce((a, b) => a + b, 0) / turnaroundSamples.length
      ).toFixed(1)
    );
  }

  // 5. Classroom Insights (strictly derived from real DB numbers)
  const insights: string[] = [];
  if (classroomPerformance.length > 0) {
    const best = [...classroomPerformance].sort(
      (a, b) => b.average - a.average
    )[0]!;
    insights.push(
      `Kelas dengan rata-rata nilai tertinggi saat ini adalah ${best.name} (${best.average} dari ${best.count} penilaian).`
    );
  }
  if (pendingReview > 0) {
    insights.push(
      `Terdapat ${pendingReview} pengumpulan tugas yang sedang menunggu penilaian Anda.`
    );
  }
  const lateStudents = studentSummaries.filter((s) => s.lateCount >= 2);
  if (lateStudents.length > 0) {
    insights.push(
      `${lateStudents.length} siswa tercatat terlambat mengumpulkan 2 kali atau lebih dan perlu tindak lanjut.`
    );
  }
  if (insights.length === 0 && teacherAssignments.length > 0) {
    insights.push(
      "Belum cukup data penilaian untuk menghasilkan ringkasan performa kelas."
    );
  }

  return {
    classroomPerformance,
    distribution,
    assignmentMetrics,
    studentSummaries,
    teachingActivity: {
      totalGiven,
      totalGraded,
      pendingReview,
      avgTurnaroundHours,
    },
    insights,
  };
}

export interface TeacherAssignmentOverview {
  id: string;
  title: string;
  subjectName: string;
  assignmentType: string;
  status: string;
  maxScore: number;
  createdAt: string;
  dueDate: string;
  semesterLabel: string;
  classes: {
    classroomId: string;
    classroomName: string;
    totalStudents: number;
    submitted: number; // sudah mengumpulkan (termasuk yang sudah dinilai)
    graded: number;
    pending: number; // sudah mengumpulkan tapi belum dinilai
  }[];
}

/**
 * Ringkasan semua tugas milik guru beserta progres pengumpulan & penilaian
 * per kelas. Dipakai halaman "Tugas & Materi" dan "Penilaian & Grading".
 */
export async function getTeacherAssignmentOverview(
  teacherId: string
): Promise<TeacherAssignmentOverview[]> {
  const assignments = await prisma.assignment.findMany({
    where: { teacherId },
    orderBy: { createdAt: "desc" },
    include: {
      subject: { select: { name: true } },
      semester: {
        select: { name: true, academicYear: { select: { name: true } } },
      },
      classes: {
        include: {
          classroom: {
            select: {
              id: true,
              name: true,
              _count: { select: { students: { where: { status: "ACTIVE" } } } },
            },
          },
        },
      },
      submissions: {
        where: { status: { in: ["SUBMITTED", "LATE_SUBMITTED", "GRADED", "REVISION_REQUESTED"] } },
        select: { classroomId: true, status: true },
      },
    },
  });

  return assignments.map((a) => ({
    id: a.id,
    title: a.title,
    subjectName: a.subject.name,
    assignmentType: a.assignmentType,
    status: a.status,
    maxScore: a.maxScore,
    createdAt: a.createdAt.toISOString(),
    dueDate: a.dueDate.toISOString(),
    semesterLabel: `${a.semester.academicYear.name} Sem ${a.semester.name}`,
    classes: a.classes.map((c) => {
      const subs = a.submissions.filter((s) => s.classroomId === c.classroomId);
      const graded = subs.filter((s) => s.status === "GRADED").length;
      const pending = subs.filter(
        (s) => s.status === "SUBMITTED" || s.status === "LATE_SUBMITTED"
      ).length;
      return {
        classroomId: c.classroomId,
        classroomName: c.classroom.name,
        totalStudents: c.classroom._count.students,
        submitted: subs.length,
        graded,
        pending,
      };
    }),
  }));
}
