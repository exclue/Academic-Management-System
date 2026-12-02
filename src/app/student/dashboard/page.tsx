import Link from "next/link";
import { format } from "date-fns";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  ClipboardCheck,
  Megaphone,
} from "lucide-react";
import { requireStudent } from "@/lib/session";
import { prisma } from "@/lib/db";
import { getStudentDashboardData } from "@/services/student-queries";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { StatusBadge } from "@/components/shared/status-badge";

function getGreeting(hour: number) {
  if (hour < 12) return "Selamat pagi";
  if (hour < 15) return "Selamat siang";
  if (hour < 18) return "Selamat sore";
  return "Selamat malam";
}

export default async function StudentDashboardPage() {
  const { user, student } = await requireStudent();
  const [data, classroomInfo] = await Promise.all([
    getStudentDashboardData({
      id: student.id,
      userId: user.id,
      majorId: student.majorId,
      gradeLevelId: student.gradeLevelId,
      classroomId: student.classroomId,
    }),
    student.classroomId
      ? prisma.classroom.findUnique({
          where: { id: student.classroomId },
          select: {
            homeroomTeacher: {
              select: {
                id: true,
                user: { select: { name: true } },
              },
            },
          },
        })
      : null,
  ]);

  const homeroomTeacher = classroomInfo?.homeroomTeacher ?? null;
  const now = new Date();
  const firstName = user.name.split(" ")[0] ?? user.name;

  return (
    <div className="space-y-6">
      {/* Personal Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-medium text-muted-foreground">
            {format(now, "EEEE, dd MMMM yyyy")} &middot; NIS {student.nis}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            {getGreeting(now.getHours())}, {firstName}
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {student.classroom?.name ?? `Tingkat ${student.gradeLevel.code}`}{" "}
            &middot; {student.major.name} &middot; Angkatan{" "}
            {student.cohortYear}
            {homeroomTeacher ? (
              <>
                {" "}
                &middot; Wali Kelas:{" "}
                <Link
                  href={`/student/teachers/${homeroomTeacher.id}`}
                  className="font-medium text-foreground underline-offset-4 hover:underline"
                >
                  {homeroomTeacher.user.name}
                </Link>
              </>
            ) : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm">
            <Link href="/student/assignments">Lihat Tugas</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/student/grades">Buku Nilai</Link>
          </Button>
        </div>
      </div>

      {/* Announcements */}
      {data.announcements.length > 0 ? (
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Megaphone className="h-4 w-4 text-primary" />
            <span>Pengumuman Sekolah &amp; Kelas</span>
          </div>
          <div className="mt-3 divide-y divide-border">
            {data.announcements.slice(0, 3).map((a) => (
              <div
                key={a.id}
                className="flex flex-col gap-1 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <StatusBadge value={a.priority} />
                    <p className="truncate text-sm font-medium">{a.title}</p>
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                    {a.content}
                  </p>
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {format(a.publishAt, "dd MMM")}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Academic Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Tugas</CardDescription>
            <CardTitle className="text-2xl font-bold font-mono">
              {data.summary.totalAssignments}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Diberikan untuk kelas Anda
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Sudah Dikumpulkan</CardDescription>
            <CardTitle className="text-2xl font-bold font-mono text-primary">
              {data.summary.submittedCount}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Submitted &amp; Graded
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Belum Dikerjakan</CardDescription>
            <CardTitle className="text-2xl font-bold font-mono">
              {data.summary.pendingCount}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Menunggu pengumpulan
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Terlambat / Missing</CardDescription>
            <CardTitle
              className={`text-2xl font-bold font-mono ${
                data.summary.lateOrMissingCount > 0 ? "text-destructive" : ""
              }`}
            >
              {data.summary.lateOrMissingCount}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Melewati tenggat
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Rata-rata Akademik</CardDescription>
            <CardTitle className="text-2xl font-bold font-mono text-primary">
              {data.summary.academicAverage ?? "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Rata-rata tertimbang
          </CardContent>
        </Card>
      </div>

      {/* Upcoming Deadlines + Recent Grades */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="text-base font-semibold">
                Deadline Tugas Terdekat
              </CardTitle>
              <CardDescription>
                Segera selesaikan sebelum batas waktu
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/student/assignments">
                Semua Tugas
                <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {data.upcomingDeadlines.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted-foreground">
                <ClipboardCheck className="mx-auto mb-2 h-5 w-5" />
                Tidak ada deadline tugas aktif yang belum dikumpulkan.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {data.upcomingDeadlines.map((a) => (
                  <Link
                    key={a.id}
                    href={`/student/assignments/${a.id}`}
                    className="flex items-center justify-between gap-3 py-3 hover:opacity-80"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{a.title}</p>
                      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Calendar className="h-3 w-3" />
                        {a.subject.name} &middot; Tenggat{" "}
                        {format(a.dueDate, "dd MMM, HH:mm")}
                      </p>
                    </div>
                    <StatusBadge value={a.effectiveStatus} />
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="text-base font-semibold">
                Nilai Terbaru
              </CardTitle>
              <CardDescription>
                Penilaian yang baru diterbitkan guru
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/student/grades">Buku Nilai</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {data.recentGrades.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted-foreground">
                <BookOpen className="mx-auto mb-2 h-5 w-5" />
                Belum ada tugas yang dinilai.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {data.recentGrades.map((g) => (
                  <div
                    key={g.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {g.assignment?.title ?? g.assignmentTitle ?? "Tugas"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {g.subject.name} &middot;{" "}
                        {format(g.gradedAt, "dd MMM yyyy")}
                      </p>
                    </div>
                    <span className="font-mono text-base font-bold text-primary">
                      {g.finalScore}
                      <span className="text-xs font-normal text-muted-foreground">
                        /{g.assignment?.maxScore ?? g.assignmentMaxScore ?? 100}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
