import Link from "next/link";
import { format } from "date-fns";
import { ClipboardCheck, Eye, Plus } from "lucide-react";
import { requireTeacher } from "@/lib/session";
import { prisma } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";

export default async function TeacherAssignmentsPage() {
  const { teacher } = await requireTeacher();

  const assignments = await prisma.assignment.findMany({
    where: { teacherId: teacher.id },
    orderBy: { createdAt: "desc" },
    include: {
      subject: { select: { name: true } },
      semester: {
        select: { name: true, academicYear: { select: { name: true } } },
      },
      classes: { include: { classroom: { select: { name: true } } } },
      _count: { select: { submissions: true, grades: true } },
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Manajemen Tugas</h1>
          <p className="text-sm text-muted-foreground">
            Buat tugas untuk satu atau beberapa kelas sekaligus dengan kebijakan
            deadline dan bobot nilai.
          </p>
        </div>
        <Button asChild>
          <Link href="/teacher/assignments/create">
            <Plus className="mr-1.5 h-4 w-4" />
            Buat Tugas Baru
          </Link>
        </Button>
      </div>

      {assignments.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="Belum ada tugas dibuat"
          description="Buat tugas pertama untuk kelas yang Anda ampu."
          action={
            <Button asChild>
              <Link href="/teacher/assignments/create">Buat Tugas</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {assignments.map((a) => (
            <div
              key={a.id}
              className="flex flex-col justify-between rounded-xl border border-border bg-card p-5"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <StatusBadge value={a.status} />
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
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {a.classes.map((c) => (
                    <Badge key={c.id} variant="outline">
                      {c.classroom.name}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                <div>
                  <p>Deadline: {format(a.dueDate, "dd MMM yyyy, HH:mm")}</p>
                  <p>
                    {a._count.submissions} pengumpulan &middot;{" "}
                    {a._count.grades} dinilai
                  </p>
                </div>
                <Button asChild size="sm" variant="outline">
                  <Link href={`/teacher/assignments/${a.id}`}>
                    <Eye className="mr-1.5 h-3.5 w-3.5" />
                    Kelola
                  </Link>
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
