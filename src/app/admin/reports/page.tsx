import { requireSuperAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import {
  SchoolReportsClient,
  type ReportGradeRow,
} from "@/components/admin/school-reports-client";

export default async function AdminReportsPage() {
  await requireSuperAdmin();

  const [grades, years, majors, gradeLevels, classrooms, subjects] =
    await Promise.all([
      prisma.grade.findMany({
        orderBy: { gradedAt: "desc" },
        take: 500,
        include: {
          student: {
            include: {
              user: { select: { name: true } },
              major: { select: { code: true } },
              gradeLevel: { select: { code: true } },
              classroom: { select: { name: true } },
            },
          },
          subject: { select: { name: true } },
          assignment: { select: { title: true, maxScore: true } },
          semester: {
            include: { academicYear: { select: { name: true } } },
          },
        },
      }),
      prisma.academicYear.findMany({ orderBy: { startDate: "desc" } }),
      prisma.major.findMany({ orderBy: { code: "asc" } }),
      prisma.gradeLevel.findMany({ orderBy: { order: "asc" } }),
      prisma.classroom.findMany({
        where: { isActive: true, academicYear: { isCurrent: true } },
        orderBy: { name: "asc" },
      }),
      prisma.subject.findMany({ orderBy: { name: "asc" } }),
    ]);

  const rows: ReportGradeRow[] = grades.map((g) => ({
    studentName: g.student.user.name,
    nis: g.student.nis,
    majorCode: g.student.major.code,
    gradeCode: g.student.gradeLevel.code,
    classroomName: g.student.classroom?.name ?? "—",
    subjectName: g.subject.name,
    assignmentTitle: g.assignment?.title ?? g.assignmentTitle ?? "Tugas",
    academicYearName: g.semester.academicYear.name,
    semesterName: g.semester.name,
    finalScore: g.finalScore,
    maxScore: g.assignment?.maxScore ?? g.assignmentMaxScore ?? 100,
  }));

  return (
    <SchoolReportsClient
      rows={rows}
      academicYears={years.map((y) => y.name)}
      majors={majors.map((m) => m.code)}
      gradeLevels={gradeLevels.map((g) => g.code)}
      classrooms={Array.from(new Set(classrooms.map((c) => c.name)))}
      subjects={subjects.map((s) => s.name)}
    />
  );
}
