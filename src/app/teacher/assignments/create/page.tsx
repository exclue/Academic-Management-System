import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireTeacher } from "@/lib/session";
import { getTeacherAssignmentsContext } from "@/services/teacher-queries";
import { Button } from "@/components/ui/button";
import { TeacherAssignmentForm } from "@/components/teacher/teacher-assignment-form";

export default async function TeacherCreateAssignmentPage() {
  const { teacher } = await requireTeacher();
  const { teacherAssignments, semesters } = await getTeacherAssignmentsContext(
    teacher.id
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/teacher/assignments">
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          Kembali ke Daftar Tugas
        </Link>
      </Button>

      <TeacherAssignmentForm
        teachingOptions={teacherAssignments
          .filter((ta) => ta.subject.isActive)
          .map((ta) => ({
          subjectId: ta.subject.id,
          subjectName: ta.subject.name,
          classroomId: ta.classroom.id,
          classroomName: ta.classroom.name,
        }))}
        semesters={semesters.map((s) => ({
          id: s.id,
          label: `${s.academicYear.name} — Semester ${s.name}`,
          isCurrent: s.isCurrent,
        }))}
        blobUploadEnabled={Boolean(process.env.BLOB_READ_WRITE_TOKEN)}
      />
    </div>
  );
}
