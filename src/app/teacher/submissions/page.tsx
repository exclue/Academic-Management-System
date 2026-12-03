import { requireTeacher } from "@/lib/session";
import { prisma } from "@/lib/db";
import { getTeacherAssignmentOverview } from "@/services/teacher-queries";
import {
  SubmissionsWorkspace,
  type TeacherSubmissionRow,
} from "@/components/teacher/submissions-workspace";

export default async function TeacherSubmissionsPage({
  searchParams,
}: {
  searchParams: Promise<{ assignment?: string }>;
}) {
  const { assignment: assignmentParam } = await searchParams;
  const { teacher } = await requireTeacher();

  const [assignments, submissions] = await Promise.all([
    getTeacherAssignmentOverview(teacher.id),
    prisma.submission.findMany({
    where: {
      assignment: { teacherId: teacher.id },
      status: { not: "NOT_STARTED" },
    },
    include: {
      student: { include: { user: { select: { name: true } } } },
      classroom: { select: { name: true } },
      assignment: {
        select: {
          id: true,
          title: true,
          maxScore: true,
          subject: { select: { name: true } },
        },
      },
      grade: { select: { finalScore: true, feedback: true } },
    },
    orderBy: [{ submittedAt: "desc" }],
    }),
  ]);

  const rows: TeacherSubmissionRow[] = submissions.map((s) => ({
    id: s.id,
    studentName: s.student.user.name,
    nis: s.student.nis,
    classroomId: s.classroomId,
    classroomName: s.classroom.name,
    assignmentId: s.assignment.id,
    assignmentTitle: s.assignment.title,
    subjectName: s.assignment.subject.name,
    maxScore: s.assignment.maxScore,
    status: s.status,
    isLate: s.isLate,
    submittedAt: s.submittedAt ? s.submittedAt.toISOString() : null,
    finalScore: s.grade?.finalScore ?? null,
    feedback: s.grade?.feedback ?? null,
  }));

  return (
    <SubmissionsWorkspace
      assignments={assignments}
      submissions={rows}
      initialAssignmentId={assignmentParam}
    />
  );
}
