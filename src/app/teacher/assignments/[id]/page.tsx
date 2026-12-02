import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireTeacher } from "@/lib/session";
import { prisma } from "@/lib/db";
import { getTeacherAssignmentsContext } from "@/services/teacher-queries";
import { Button } from "@/components/ui/button";
import { TeacherAssignmentForm } from "@/components/teacher/teacher-assignment-form";

function toDateTimeLocal(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default async function TeacherEditAssignmentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { teacher } = await requireTeacher();
  const { id } = await params;

  const [assignment, ctx] = await Promise.all([
    prisma.assignment.findFirst({
      where: { id, teacherId: teacher.id },
      include: {
        classes: true,
        attachments: true,
      },
    }),
    getTeacherAssignmentsContext(teacher.id),
  ]);

  if (!assignment) notFound();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/teacher/assignments">
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          Kembali ke Daftar Tugas
        </Link>
      </Button>

      <TeacherAssignmentForm
        assignmentId={assignment.id}
        teachingOptions={ctx.teacherAssignments.map((ta) => ({
          subjectId: ta.subject.id,
          subjectName: ta.subject.name,
          classroomId: ta.classroom.id,
          classroomName: ta.classroom.name,
        }))}
        semesters={ctx.semesters.map((s) => ({
          id: s.id,
          label: `${s.academicYear.name} — Semester ${s.name}`,
          isCurrent: s.isCurrent,
        }))}
        blobUploadEnabled={Boolean(process.env.BLOB_READ_WRITE_TOKEN)}
        initialValues={{
          title: assignment.title,
          description: assignment.description,
          instructions: assignment.instructions ?? "",
          subjectId: assignment.subjectId,
          semesterId: assignment.semesterId,
          classroomIds: assignment.classes.map((c) => c.classroomId),
          startAt: toDateTimeLocal(assignment.startAt),
          dueDate: toDateTimeLocal(assignment.dueDate),
          maxScore: assignment.maxScore,
          weight: assignment.weight,
          assignmentType: assignment.assignmentType,
          submissionType: assignment.submissionType,
          latePolicy: assignment.latePolicy,
          latePenaltyPercent: assignment.latePenaltyPercent,
          status: assignment.status,
          attachmentUrl: assignment.attachments[0]?.fileUrl ?? "",
          attachmentName: assignment.attachments[0]?.fileName ?? "",
        }}
      />
    </div>
  );
}
