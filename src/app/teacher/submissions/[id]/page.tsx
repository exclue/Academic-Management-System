import Link from "next/link";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import { ArrowLeft, Download, History } from "lucide-react";
import { requireTeacher } from "@/lib/session";
import { prisma } from "@/lib/db";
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
import { SubmissionGraderForm } from "@/components/teacher/submission-grader-form";

export default async function TeacherSubmissionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { teacher } = await requireTeacher();
  const { id } = await params;

  const submission = await prisma.submission.findUnique({
    where: { id },
    include: {
      student: { include: { user: { select: { name: true, email: true } } } },
      classroom: { select: { name: true } },
      assignment: {
        include: { subject: { select: { name: true } } },
      },
      files: true,
      grade: {
        include: {
          history: {
            orderBy: { changedAt: "desc" },
            include: { changedBy: { select: { name: true } } },
          },
        },
      },
    },
  });

  if (!submission || submission.assignment.teacherId !== teacher.id) {
    notFound();
  }

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/teacher/submissions">
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          Kembali ke Pengumpulan
        </Link>
      </Button>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge value={submission.status} />
                <span className="text-xs font-medium text-primary">
                  {submission.assignment.subject.name} &middot;{" "}
                  {submission.classroom.name}
                </span>
              </div>
              <CardTitle className="pt-1 text-xl">
                {submission.assignment.title}
              </CardTitle>
              <CardDescription>
                Siswa: {submission.student.user.name} (NIS{" "}
                {submission.student.nis}) &middot; Dikumpulkan:{" "}
                {submission.submittedAt
                  ? format(submission.submittedAt, "dd MMM yyyy, HH:mm")
                  : "—"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold">Jawaban Teks</h3>
                <div className="mt-2 rounded-lg border border-border bg-secondary/40 p-4 text-sm whitespace-pre-wrap leading-relaxed">
                  {submission.textAnswer || "Tidak ada jawaban teks."}
                </div>
              </div>

              {submission.files.length > 0 ? (
                <div>
                  <h3 className="text-sm font-semibold">File Lampiran</h3>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {submission.files.map((f) => (
                      <Button key={f.id} asChild variant="outline" size="sm">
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
            </CardContent>
          </Card>

          {/* Grade Change History */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <History className="h-4 w-4 text-primary" />
                Riwayat Perubahan Nilai
              </CardTitle>
            </CardHeader>
            <CardContent>
              {!submission.grade || submission.grade.history.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Belum ada riwayat penilaian.
                </p>
              ) : (
                <div className="divide-y divide-border">
                  {submission.grade.history.map((h) => (
                    <div
                      key={h.id}
                      className="flex flex-col gap-1 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="font-medium text-foreground">
                          {h.previousScore !== null
                            ? `${h.previousScore} → ${h.newScore}`
                            : `Nilai awal: ${h.newScore}`}
                        </p>
                        <p className="text-muted-foreground">
                          Oleh {h.changedBy?.name ?? "Guru / Akun Dihapus"}
                          {h.reason ? ` · Alasan: ${h.reason}` : ""}
                        </p>
                      </div>
                      <span className="text-muted-foreground">
                        {format(h.changedAt, "dd MMM yyyy, HH:mm")}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">Form Penilaian</CardTitle>
            <CardDescription>
              Skor tersinkron langsung dengan Buku Nilai Digital
            </CardDescription>
          </CardHeader>
          <CardContent>
            <SubmissionGraderForm
              submissionId={submission.id}
              maxScore={submission.assignment.maxScore}
              isLate={submission.isLate}
              latePolicy={submission.assignment.latePolicy}
              latePenaltyPercent={submission.assignment.latePenaltyPercent}
              initialRawScore={submission.grade?.rawScore ?? null}
              initialFeedback={submission.grade?.feedback ?? ""}
              initialRevisionRequested={
                submission.grade?.revisionRequested ?? false
              }
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
