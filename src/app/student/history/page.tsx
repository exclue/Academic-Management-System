import { format } from "date-fns";
import { History } from "lucide-react";
import { requireStudent } from "@/lib/session";
import { prisma } from "@/lib/db";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { SearchableBlock } from "@/components/shared/searchable-block";

export default async function StudentAcademicHistoryPage() {
  const { student } = await requireStudent();

  const [classHistories, pastGrades] = await Promise.all([
    prisma.studentClassHistory.findMany({
      where: { studentId: student.id },
      orderBy: { recordedAt: "desc" },
      include: {
        academicYear: { select: { name: true, isCurrent: true } },
        classroom: { select: { name: true } },
        gradeLevel: { select: { code: true } },
        major: { select: { code: true, name: true } },
      },
    }),
    prisma.grade.findMany({
      where: { studentId: student.id },
      include: {
        subject: { select: { name: true } },
        assignment: { select: { title: true, maxScore: true } },
        semester: {
          include: { academicYear: { select: { name: true, isCurrent: true } } },
        },
      },
      orderBy: { gradedAt: "desc" },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Riwayat Akademik</h1>
        <p className="text-sm text-muted-foreground">
          Rekam jejak penempatan kelas, kenaikan tingkat, dan nilai dari
          semester maupun tahun ajaran sebelumnya.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Riwayat Kelas &amp; Kenaikan</CardTitle>
          <CardDescription>
            Riwayat dipertahankan penuh meskipun tahun ajaran berganti
          </CardDescription>
        </CardHeader>
        <CardContent>
          {classHistories.length === 0 ? (
            <EmptyState
              icon={History}
              title="Belum ada riwayat kelas"
              description="Riwayat kelas tiap tahun ajaran akan tercatat di sini."
            />
          ) : (
            <div className="divide-y divide-border">
              {classHistories.map((h) => (
                <div
                  key={h.id}
                  data-search={`${h.academicYear.name} ${h.classroom?.name ?? ""} ${h.major.name}`}
                  className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="font-semibold text-sm">
                      TA {h.academicYear.name} &middot;{" "}
                      {h.classroom?.name ?? `${h.gradeLevel.code} ${h.major.code}`}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {h.major.name}
                      {h.notes ? ` · ${h.notes}` : ""}
                    </p>
                  </div>
                  <StatusBadge value={h.status} />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Arsip Nilai Lintas Semester</CardTitle>
        </CardHeader>
        <CardContent>
          {pastGrades.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Belum ada nilai tersimpan.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {pastGrades.map((g) => (
                <div
                  key={g.id}
                  data-search={`${g.subject.name} ${g.assignment?.title ?? g.assignmentTitle ?? ""}`}
                  className="flex items-center justify-between gap-3 py-2.5 text-sm"
                >
                  <div>
                    <p className="font-medium">
                      {g.subject.name} —{" "}
                      {g.assignment?.title ?? g.assignmentTitle ?? "Tugas"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      TA {g.semester.academicYear.name} Sem {g.semester.name}{" "}
                      &middot; {format(g.gradedAt, "dd MMM yyyy")}
                    </p>
                  </div>
                  <span className="font-mono font-bold text-primary">
                    {g.finalScore} /{" "}
                    {g.assignment?.maxScore ?? g.assignmentMaxScore ?? 100}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
