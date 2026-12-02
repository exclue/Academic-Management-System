import { requireStudent } from "@/lib/session";
import { getStudentAnalyticsData } from "@/services/student-queries";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  StudentGradeProgressChart,
  StudentSubjectComparisonChart,
} from "@/components/student/student-analytics-charts";

export default async function StudentAnalyticsPage() {
  const { student } = await requireStudent();
  const data = await getStudentAnalyticsData(student.id, student.classroomId);
  const { metrics } = data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Analitik Perkembangan Akademik
        </h1>
        <p className="text-sm text-muted-foreground">
          Seluruh indikator dan ringkasan dihasilkan secara langsung dari data
          tugas, pengumpulan, dan penilaian Anda.
        </p>
      </div>

      {/* KPI Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Assignment Completion Rate</CardDescription>
            <CardTitle className="text-2xl font-bold font-mono text-primary">
              {metrics.completionRate}%
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <Progress value={metrics.completionRate} className="h-1.5" />
            <p className="text-xs text-muted-foreground">
              {metrics.completed} dari {metrics.total} tugas dikumpulkan
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>On-Time Submission Rate</CardDescription>
            <CardTitle className="text-2xl font-bold font-mono">
              {metrics.onTimeRate}%
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <Progress value={metrics.onTimeRate} className="h-1.5" />
            <p className="text-xs text-muted-foreground">
              {metrics.onTime} tepat waktu &middot; {metrics.late} terlambat
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Academic Average</CardDescription>
            <CardTitle className="text-2xl font-bold font-mono text-primary">
              {metrics.gradedCount > 0 ? metrics.academicAverage : "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Berdasarkan {metrics.gradedCount} penilaian tertimbang
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Missing Assignments</CardDescription>
            <CardTitle
              className={`text-2xl font-bold font-mono ${
                metrics.missing > 0 ? "text-destructive" : ""
              }`}
            >
              {metrics.missing}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Tugas melewati batas waktu tanpa pengumpulan
          </CardContent>
        </Card>
      </div>

      {/* Academic Insights */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Academic Insights</CardTitle>
          <CardDescription>
            Ringkasan perkembangan berbasis data aktual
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

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Academic Trend (Perkembangan Nilai)
            </CardTitle>
            <CardDescription>Progres skor dari waktu ke waktu</CardDescription>
          </CardHeader>
          <CardContent>
            <StudentGradeProgressChart data={data.gradeProgress} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Subject Comparison (Perbandingan Mata Pelajaran)
            </CardTitle>
            <CardDescription>Rata-rata tertimbang tiap mapel</CardDescription>
          </CardHeader>
          <CardContent>
            <StudentSubjectComparisonChart data={data.subjectComparison} />
          </CardContent>
        </Card>
      </div>

      {/* Submission Habit */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Submission Habit &amp; Learning Consistency
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-3">
            {data.habitBreakdown.map((item) => (
              <div
                key={item.label}
                className="rounded-lg border border-border bg-secondary/40 p-4"
              >
                <p className="text-xs text-muted-foreground">{item.label}</p>
                <p className="mt-1 text-2xl font-bold font-mono">
                  {item.count}
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
