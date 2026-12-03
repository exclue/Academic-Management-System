import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { requireSuperAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MajorGradeComparisonChart } from "@/components/admin/admin-dashboard-charts";
import {
  FacilityUtilizationChart,
  TeacherActivityBarChart,
} from "@/components/admin/school-analytics-charts";
import { SearchableBlock } from "@/components/shared/searchable-block";

export default async function AdminSchoolAnalyticsPage() {
  await requireSuperAdmin();

  const [
    settings,
    majors,
    students,
    teachers,
    assignments,
    submissions,
    grades,
    rooms,
  ] = await Promise.all([
    prisma.schoolSetting.findUnique({ where: { id: "default" } }),
    prisma.major.findMany({ orderBy: { code: "asc" } }),
    prisma.student.findMany({
      where: { status: "ACTIVE", user: { deletedAt: null } },
      include: {
        user: { select: { name: true } },
        classroom: { select: { name: true } },
        major: { select: { code: true } },
        grades: { select: { finalScore: true } },
        submissions: { select: { status: true, isLate: true } },
      },
    }),
    prisma.teacher.findMany({
      where: { user: { accountStatus: "ACTIVE", deletedAt: null } },
      include: {
        user: { select: { name: true } },
        _count: { select: { createdAssignments: true, gradedSubmissions: true } },
      },
    }),
    prisma.assignment.findMany({
      where: { status: "PUBLISHED" },
      include: { classes: { select: { classroomId: true } } },
    }),
    prisma.submission.findMany({ select: { status: true, isLate: true } }),
    prisma.grade.findMany({
      include: { student: { select: { majorId: true } } },
    }),
    prisma.schoolRoom.findMany({
      include: { _count: { select: { schedules: true } } },
    }),
  ]);

  const passingGrade = settings?.passingGrade ?? 75;

  // Department / Major performance
  const majorPerformance = majors.map((m) => {
    const mg = grades.filter((g) => g.student.majorId === m.id);
    return {
      name: m.code,
      average:
        mg.length > 0
          ? Number(
              (mg.reduce((s, g) => s + g.finalScore, 0) / mg.length).toFixed(1)
            )
          : 0,
      count: mg.length,
    };
  });

  // Teacher Activity
  const teacherActivity = teachers.slice(0, 8).map((t) => ({
    name: t.user.name.split(" ")[0] ?? t.user.name,
    assignments: t._count.createdAssignments,
    graded: t._count.gradedSubmissions,
  }));

  // Facility Utilization by Floor
  const floorBuckets = [
    { key: "FLOOR_1", name: "Lantai 1" },
    { key: "FLOOR_2", name: "Lantai 2" },
    { key: "FLOOR_3", name: "Lantai 3" },
    { key: "OUTDOOR", name: "Area Luar" },
  ].map((f) => ({
    name: f.name,
    schedules: rooms
      .filter((r) => r.floor === f.key)
      .reduce((sum, r) => sum + r._count.schedules, 0),
  }));

  // Student submission discipline metrics
  const onTimeCount = submissions.filter(
    (s) => (s.status === "SUBMITTED" || s.status === "GRADED") && !s.isLate
  ).length;
  const lateCount = submissions.filter((s) => s.isLate).length;
  const totalSubmissions = submissions.length;

  // At-Risk Early Indicator (for BK & school staff review)
  const atRiskCandidates = students
    .map((st) => {
      const expectedForClass = st.classroomId
        ? assignments.filter((a) =>
            a.classes.some((c) => c.classroomId === st.classroomId)
          ).length
        : 0;
      const submittedForStudent = st.submissions.filter(
        (s) => s.status !== "NOT_STARTED" && s.status !== "MISSING"
      ).length;
      const missingCount = Math.max(0, expectedForClass - submittedForStudent);
      const lateSubCount = st.submissions.filter((s) => s.isLate).length;
      const avgScore =
        st.grades.length > 0
          ? Number(
              (
                st.grades.reduce((sum, g) => sum + g.finalScore, 0) /
                st.grades.length
              ).toFixed(1)
            )
          : null;

      const signals: string[] = [];
      if (missingCount >= 2) signals.push(`${missingCount} tugas belum terkumpul`);
      if (lateSubCount >= 2) signals.push(`${lateSubCount} pengumpulan terlambat`);
      if (avgScore !== null && avgScore < passingGrade) {
        signals.push(`Rata-rata ${avgScore} (< KKM ${passingGrade})`);
      }

      return {
        id: st.id,
        name: st.user.name,
        nis: st.nis,
        classroom: st.classroom?.name ?? st.major.code,
        avgScore,
        signals,
      };
    })
    .filter((item) => item.signals.length > 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Analitik Akademik &amp; Operasional Sekolah
        </h1>
        <p className="text-sm text-muted-foreground">
          Gabungan data nilai, kedisiplinan pengumpulan, aktivitas guru,
          perbandingan jurusan, penggunaan ruangan, serta indikator awal siswa.
        </p>
      </div>

      {/* Overview Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Ketepatan Waktu Pengumpulan</CardDescription>
            <CardTitle className="text-2xl font-bold font-mono text-primary">
              {totalSubmissions > 0
                ? `${Math.round((onTimeCount / totalSubmissions) * 100)}%`
                : "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {onTimeCount} tepat waktu &middot; {lateCount} terlambat
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Penilaian Tercatat</CardDescription>
            <CardTitle className="text-2xl font-bold font-mono">
              {grades.length}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Di seluruh mata pelajaran &amp; jurusan
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Jadwal Ruangan</CardDescription>
            <CardTitle className="text-2xl font-bold font-mono">
              {floorBuckets.reduce((s, f) => s + f.schedules, 0)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Tersebar di {rooms.length} ruangan sekolah
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Indikator Perlu Pendampingan</CardDescription>
            <CardTitle className="text-2xl font-bold font-mono">
              {atRiskCandidates.length}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Siswa untuk tinjauan awal BK / wali kelas
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Department Analytics (Jurusan)
            </CardTitle>
            <CardDescription>Rata-rata nilai antarjurusan</CardDescription>
          </CardHeader>
          <CardContent>
            <MajorGradeComparisonChart data={majorPerformance} label="jurusan" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Teacher Analytics</CardTitle>
            <CardDescription>Tugas dibuat &amp; dinilai oleh guru</CardDescription>
          </CardHeader>
          <CardContent>
            <TeacherActivityBarChart data={teacherActivity} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Facility Analytics</CardTitle>
            <CardDescription>Penggunaan ruangan per area/lantai</CardDescription>
          </CardHeader>
          <CardContent>
            <FacilityUtilizationChart data={floorBuckets} />
          </CardContent>
        </Card>
      </div>

      {/* Student At-Risk Monitoring */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertCircle className="h-4 w-4 text-amber-700" />
            Student At-Risk Monitoring (Indikator Awal Pendampingan BK)
          </CardTitle>
          <CardDescription>
            Indikator ini disusun dari data tugas tertunda, keterlambatan, atau
            rata-rata nilai di bawah KKM ({passingGrade}) sebagai bahan evaluasi
            dan pendampingan guru BK—bukan label penilaian pribadi terhadap
            siswa.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {atRiskCandidates.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Tidak ada siswa yang memicu indikator risiko saat ini.
            </p>
          ) : (
            <SearchableBlock placeholder="Cari nama, NIS, atau kelas siswa...">
            <div className="divide-y divide-border">
              {atRiskCandidates.map((item) => (
                <Link
                  key={item.id}
                  data-search={`${item.name} ${item.nis} ${item.classroom}`}
                  href={`/admin/students/${item.id}`}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between hover:opacity-80"
                >
                  <div>
                    <p className="font-medium text-sm">
                      {item.name} ({item.classroom})
                    </p>
                    <p className="text-xs text-muted-foreground font-mono">
                      NIS {item.nis}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {item.signals.map((sig) => (
                      <Badge key={sig} variant="outline">
                        {sig}
                      </Badge>
                    ))}
                  </div>
                </Link>
              ))}
            </div>
            </SearchableBlock>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
