import { requireTeacher } from "@/lib/session";
import { getTeacherAnalyticsData } from "@/services/teacher-queries";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ClassroomComparisonChart,
  GradeDistributionChart,
} from "@/components/teacher/teacher-analytics-charts";

export default async function TeacherAnalyticsPage() {
  const { teacher } = await requireTeacher();
  const data = await getTeacherAnalyticsData(teacher.id);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Analitik Pengajaran &amp; Kelas
        </h1>
        <p className="text-sm text-muted-foreground">
          Evaluasi performa kelas, distribusi nilai, aktivitas pengajaran, dan
          perhatian siswa berdasarkan data aktual.
        </p>
      </div>

      {/* Teaching Activity Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Tugas Diberikan</CardDescription>
            <CardTitle className="text-2xl font-bold font-mono">
              {data.teachingActivity.totalGiven}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Tugas terbit
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Penilaian Selesai</CardDescription>
            <CardTitle className="text-2xl font-bold font-mono text-primary">
              {data.teachingActivity.totalGraded}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Total pengumpulan dinilai
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Belum Diperiksa</CardDescription>
            <CardTitle className="text-2xl font-bold font-mono">
              {data.teachingActivity.pendingReview}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Menunggu grading
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Rata-rata Waktu Penilaian</CardDescription>
            <CardTitle className="text-2xl font-bold font-mono">
              {data.teachingActivity.avgTurnaroundHours} jam
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Dari pengumpulan ke grading
          </CardContent>
        </Card>
      </div>

      {/* Classroom Insights */}
      {data.insights.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Classroom Insights</CardTitle>
            <CardDescription>
              Ringkasan kondisi kelas yang diturunkan langsung dari data
              penilaian dan pengumpulan
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="list-disc pl-5 space-y-1.5 text-sm text-muted-foreground">
              {data.insights.map((ins) => (
                <li key={ins}>{ins}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Perbandingan Performa Kelas</CardTitle>
            <CardDescription>Rata-rata, nilai tertinggi, dan terendah</CardDescription>
          </CardHeader>
          <CardContent>
            <ClassroomComparisonChart data={data.classroomPerformance} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Distribusi Nilai</CardTitle>
            <CardDescription>Sebaran rentang skor siswa</CardDescription>
          </CardHeader>
          <CardContent>
            <GradeDistributionChart data={data.distribution} />
          </CardContent>
        </Card>
      </div>

      {/* Assignment & Student Performance */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Analitik per Tugas</CardTitle>
          </CardHeader>
          <CardContent>
            {data.assignmentMetrics.length === 0 ? (
              <p className="text-sm text-muted-foreground">Belum ada tugas.</p>
            ) : (
              <div className="divide-y divide-border">
                {data.assignmentMetrics.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{m.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {m.subject} &middot; {m.submitted} terkumpul ({m.late}{" "}
                        terlambat)
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-primary">
                      Avg {m.avgScore}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Ringkasan Performa Siswa</CardTitle>
          </CardHeader>
          <CardContent>
            {data.studentSummaries.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Belum ada aktivitas pengumpulan siswa.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {data.studentSummaries.slice(0, 10).map((s) => (
                  <div
                    key={`${s.name}-${s.classroom}`}
                    className="flex items-center justify-between py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-medium">{s.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {s.classroom} &middot; {s.lateCount} terlambat
                      </p>
                    </div>
                    <span className="font-mono font-semibold">
                      {s.avgScore !== null ? s.avgScore : "—"}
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
