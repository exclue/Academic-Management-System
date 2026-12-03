import Link from "next/link";
import { format } from "date-fns";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  Clock,
  GraduationCap,
  Plus,
} from "lucide-react";
import { requireTeacher } from "@/lib/session";
import { prisma } from "@/lib/db";
import { getTeacherDashboardData } from "@/services/teacher-queries";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { StatusBadge } from "@/components/shared/status-badge";
import { HomeroomBadge } from "@/components/shared/homeroom-badge";
import { UpdatesFeed } from "@/components/shared/updates-feed";
import { getUpdatesFeed } from "@/services/updates-feed";

const DAY_NAMES = ["", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];

export default async function TeacherDashboardPage() {
  const { user, teacher } = await requireTeacher();
  const [data, homeroomClasses, feed] = await Promise.all([
    getTeacherDashboardData(teacher.id),
    prisma.classroom.findMany({
      where: {
        homeroomTeacherId: teacher.id,
        isActive: true,
        academicYear: { isCurrent: true },
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    getUpdatesFeed({ role: "TEACHER", userId: user.id, teacherId: teacher.id }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Portal Pendidik &middot;{" "}
            {data.subjects.map((s) => s.name).join(", ") || "Belum ada mapel"}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">
              Selamat datang, {user.name}
            </h1>
            {homeroomClasses.map((hc) => (
              <HomeroomBadge key={hc.id} classroomName={hc.name} size="md" />
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            {teacher.nip ? `NIP ${teacher.nip} · ` : ""}
            Kelola tugas, penilaian, dan buku nilai digital kelas Anda.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm">
            <Link href="/teacher/assignments/create">
              <Plus className="mr-1.5 h-4 w-4" />
              Buat Tugas
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/teacher/gradebook">Buka Buku Nilai</Link>
          </Button>
        </div>
      </div>

      <UpdatesFeed items={feed} />

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <GraduationCap className="h-3.5 w-3.5" />
              Kelas &amp; Siswa Diajar
            </CardDescription>
            <CardTitle className="text-2xl font-bold font-mono">
              {data.summary.classesCount}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                kelas
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Total {data.summary.totalStudents} siswa &middot;{" "}
            {data.summary.subjectsCount} mapel
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <ClipboardCheck className="h-3.5 w-3.5" />
              Tugas Aktif
            </CardDescription>
            <CardTitle className="text-2xl font-bold font-mono">
              {data.summary.activeAssignmentsCount}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Sedang berjalan
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              Menunggu Penilaian
            </CardDescription>
            <CardTitle className="text-2xl font-bold font-mono text-primary">
              {data.summary.pendingGradingCount}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Pengumpulan belum dinilai
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5" />
              Rata-rata Kelas
            </CardDescription>
            <CardTitle className="text-2xl font-bold font-mono">
              {data.classAverages[0]?.average ?? "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {data.classAverages[0]
              ? `${data.classAverages[0].classroomName}`
              : "Belum ada penilaian"}
          </CardContent>
        </Card>
      </div>

      {/* Pending Grading + Teaching Schedule */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="text-base font-semibold">
                Pending Grading (Perlu Dinilai)
              </CardTitle>
              <CardDescription>
                Pengumpulan terbaru yang siap diperiksa
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/teacher/submissions">
                Semua &amp; Bulk Grading
                <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {data.pendingSubmissions.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Semua pengumpulan yang masuk telah selesai dinilai.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {data.pendingSubmissions.map((sub) => (
                  <Link
                    key={sub.id}
                    href={`/teacher/submissions/${sub.id}`}
                    className="flex items-center justify-between gap-3 py-3 hover:opacity-80"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {sub.student.user.name} &middot; {sub.classroom.name}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {sub.assignment.title} &middot;{" "}
                        {sub.submittedAt
                          ? format(sub.submittedAt, "dd MMM, HH:mm")
                          : ""}
                      </p>
                    </div>
                    <StatusBadge value={sub.status} />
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
                Jadwal Mengajar
              </CardTitle>
              <CardDescription>Ruangan &amp; kelas aktif</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/teacher/schedule">Lihat</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {data.teachingSchedules.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted-foreground">
                <CalendarDays className="mx-auto mb-2 h-5 w-5" />
                Jadwal mengajar ditetapkan oleh Super Admin.
              </div>
            ) : (
              <div className="space-y-2.5">
                {data.teachingSchedules.slice(0, 5).map((s) => (
                  <div
                    key={s.id}
                    className="rounded-lg border border-border p-3 text-xs"
                  >
                    <div className="flex items-center justify-between font-semibold">
                      <span>{s.classroom.name}</span>
                      <span className="font-mono text-primary">
                        {DAY_NAMES[s.dayOfWeek]} {s.startTime}–{s.endTime}
                      </span>
                    </div>
                    <p className="mt-0.5 text-muted-foreground">
                      {s.subject?.name ?? "Mapel"} &middot; {s.room.name}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Class Averages & Recent Submissions */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">
              Rata-rata Nilai per Kelas
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.classAverages.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Belum ada nilai yang direkam.
              </p>
            ) : (
              <div className="space-y-2.5">
                {data.classAverages.map((ca) => (
                  <div
                    key={ca.classroomName}
                    className="flex items-center justify-between rounded-lg border border-border px-3.5 py-2.5 text-sm"
                  >
                    <span className="font-medium">{ca.classroomName}</span>
                    <span className="font-mono font-semibold text-primary">
                      {ca.average}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">
              Aktivitas Pengumpulan Terbaru
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.recentSubmissions.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Belum ada pengumpulan siswa.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {data.recentSubmissions.map((sub) => (
                  <div
                    key={sub.id}
                    className="flex items-center justify-between py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {sub.student.user.name} ({sub.classroom.name})
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {sub.assignment.title}
                      </p>
                    </div>
                    <StatusBadge value={sub.status} />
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
