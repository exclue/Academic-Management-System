import Link from "next/link";
import { format } from "date-fns";
import { ArrowRight, Calendar, ClipboardCheck } from "lucide-react";
import { requireStudent } from "@/lib/session";
import { getStudentAssignmentsList } from "@/services/student-queries";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { SearchableBlock } from "@/components/shared/searchable-block";

export default async function StudentAssignmentsPage() {
  const { student } = await requireStudent();
  const assignments = await getStudentAssignmentsList(
    student.id,
    student.classroomId
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Daftar Tugas</h1>
        <p className="text-sm text-muted-foreground">
          Seluruh tugas dari guru pengajar kelas{" "}
          {student.classroom?.name ?? "Anda"}. Status keterlambatan dihitung
          otomatis dari waktu pengumpulan dan tenggat.
        </p>
      </div>

      {assignments.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="Belum ada tugas"
          description="Tugas yang diterbitkan oleh guru untuk kelas Anda akan tampil di sini."
        />
      ) : (
        <SearchableBlock placeholder="Cari tugas atau mata pelajaran...">
        <div className="grid gap-4 md:grid-cols-2">
          {assignments.map((a) => (
            <div
              key={a.id}
              data-search={`${a.title} ${a.subject.name}`}
              className="flex flex-col justify-between rounded-xl border border-border bg-card p-5"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <StatusBadge value={a.effectiveStatus} />
                    <Badge variant="secondary">{a.assignmentType}</Badge>
                  </div>
                  <span className="text-xs font-medium text-primary">
                    {a.subject.name}
                  </span>
                </div>

                <h2 className="mt-3 text-base font-semibold">{a.title}</h2>
                <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                  {a.description}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  Guru: {a.teacher.user.name} &middot; Dibuat{" "}
                  {format(a.createdAt, "dd MMM yyyy")}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between gap-3 border-t border-border pt-3">
                <div className="text-xs space-y-0.5">
                  <p className="flex items-center gap-1 text-muted-foreground">
                    <Calendar className="h-3.5 w-3.5" />
                    Deadline: {format(a.dueDate, "dd MMM yyyy, HH:mm")}
                  </p>
                  {a.submission?.grade ? (
                    <p className="font-mono font-semibold text-primary">
                      Nilai: {a.submission.grade.finalScore} / {a.maxScore}
                    </p>
                  ) : null}
                </div>
                <Button asChild size="sm" variant="outline">
                  <Link href={`/student/assignments/${a.id}`}>
                    Buka Detail
                    <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
            </div>
          ))}
        </div>
        </SearchableBlock>
      )}
    </div>
  );
}
