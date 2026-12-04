import Link from "next/link";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import { ArrowLeft, Calendar, Download } from "lucide-react";
import { requireStudent } from "@/lib/session";
import { prisma } from "@/lib/db";
import { resolveEffectiveSubmissionStatus } from "@/services/student-queries";
import { toProtectedFileUrl } from "@/lib/file-url";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { StatusBadge } from "@/components/shared/status-badge";
import { StudentSubmissionForm } from "@/components/student/submission-form";

export default async function StudentAssignmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { student } = await requireStudent();
  const { id } = await params;

  if (!student.classroomId) notFound();

  const assignment = await prisma.assignment.findFirst({
    where: {
      id,
      status: "PUBLISHED",
      classes: { some: { classroomId: student.classroomId } },
    },
    include: {
      subject: { select: { name: true } },
      teacher: { include: { user: { select: { name: true } } } },
      attachments: true,
      submissions: {
        where: { studentId: student.id },
        include: { files: true, grade: true },
      },
    },
  });

  if (!assignment) notFound();

  const validTeaching = await prisma.teacherAssignment.findFirst({
    where: {
      teacherId: assignment.teacherId,
      subjectId: assignment.subjectId,
      classroomId: student.classroomId,
      isActive: true,
    },
    select: { id: true },
  });
  if (!validTeaching) notFound();

  const submission = assignment.submissions[0] ?? null;
  const effectiveStatus = resolveEffectiveSubmissionStatus({
    submissionStatus: submission?.status,
    dueDate: assignment.dueDate,
  });

  const now = new Date();
  const isPastDeadline = now > assignment.dueDate;
  let lockedReason: string | null = null;
  if (submission?.status === "GRADED") {
    lockedReason = "Tugas ini sudah dinilai dan dikunci.";
  } else if (
    isPastDeadline &&
    assignment.latePolicy === "DISALLOW" &&
    submission?.status !== "REVISION_REQUESTED"
  ) {
    lockedReason =
      "Batas waktu pengumpulan telah berakhir dan guru menonaktifkan pengumpulan terlambat.";
  }

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/student/assignments">
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          Kembali ke Daftar Tugas
        </Link>
      </Button>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge value={effectiveStatus} />
                <span className="text-xs font-medium text-primary">
                  {assignment.subject.name} &middot; {assignment.assignmentType}
                </span>
              </div>
              <CardTitle className="pt-1 text-2xl">{assignment.title}</CardTitle>
              <CardDescription className="flex flex-wrap items-center gap-2">
                <span>Guru: {assignment.teacher.user.name}</span>
                <span>&middot;</span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  Deadline: {format(assignment.dueDate, "dd MMM yyyy, HH:mm")}
                </span>
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div>
                <h3 className="font-semibold">Deskripsi</h3>
                <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                  {assignment.description}
                </p>
              </div>
              {assignment.instructions ? (
                <div>
                  <h3 className="font-semibold">Instruksi Pengerjaan</h3>
                  <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                    {assignment.instructions}
                  </p>
                </div>
              ) : null}

              {assignment.attachments.length > 0 ? (
                <div>
                  <h3 className="font-semibold">Lampiran dari Guru</h3>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {assignment.attachments.map((att) => (
                      <Button key={att.id} asChild variant="outline" size="sm">
                        <a
                          href={toProtectedFileUrl(att.fileUrl, {
                            download: true,
                            name: att.fileName,
                          })}
                          download={att.fileName}
                        >
                          <Download className="mr-1.5 h-3.5 w-3.5" />
                          {att.fileName}
                        </a>
                      </Button>
                    ))}
                  </div>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Pengumpulan Pekerjaan</CardTitle>
              <CardDescription>
                {submission?.submittedAt
                  ? `Terakhir dikirim: ${format(submission.submittedAt, "dd MMM yyyy, HH:mm")}`
                  : "Kirim jawaban teks atau file lampiran Anda."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {submission?.files && submission.files.length > 0 ? (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-muted-foreground">
                    File yang telah Anda kirim:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {submission.files.map((f) => (
                      <Button key={f.id} asChild size="sm" variant="secondary">
                        <a
                          href={toProtectedFileUrl(f.fileUrl, {
                            download: true,
                            name: f.fileName,
                          })}
                          download={f.fileName}
                        >
                          <Download className="mr-1.5 h-3.5 w-3.5" />
                          {f.fileName}
                        </a>
                      </Button>
                    ))}
                  </div>
                </div>
              ) : null}

              <StudentSubmissionForm
                assignmentId={assignment.id}
                submissionType={assignment.submissionType}
                initialTextAnswer={submission?.textAnswer ?? ""}
                lockedReason={lockedReason}
                blobUploadEnabled={Boolean(process.env.BLOB_READ_WRITE_TOKEN)}
              />
            </CardContent>
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">Hasil Penilaian</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Status</span>
              <StatusBadge value={effectiveStatus} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Nilai</span>
              <span className="font-mono font-bold text-primary">
                {submission?.grade
                  ? `${submission.grade.finalScore} / ${assignment.maxScore}`
                  : "Belum dinilai"}
              </span>
            </div>
            <div className="border-t border-border pt-3">
              <p className="text-xs font-semibold uppercase text-muted-foreground">
                Feedback Guru
              </p>
              <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                {submission?.grade?.feedback || "Belum ada catatan feedback."}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
