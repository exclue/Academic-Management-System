import Link from "next/link";
import { format } from "date-fns";
import {
  ArrowRight,
  Building2,
  ClipboardCheck,
  GraduationCap,
  Users,
} from "lucide-react";
import { requireSuperAdmin } from "@/lib/session";
import { getSuperAdminDashboardData } from "@/services/admin-queries";
import { getUpdatesFeed } from "@/services/updates-feed";
import { UpdatesFeed } from "@/components/shared/updates-feed";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  MajorGradeComparisonChart,
  SchoolMonthlyChart,
} from "@/components/admin/admin-dashboard-charts";

export default async function SuperAdminDashboardPage() {
  const { user } = await requireSuperAdmin();
  const [data, feed] = await Promise.all([
    getSuperAdminDashboardData(),
    getUpdatesFeed({ role: "ADMIN", userId: user.id }),
  ]);
  const { kpis } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Pusat Kendali Sekolah
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            Dashboard Super Admin
          </h1>
          <p className="text-sm text-muted-foreground">
            Selamat datang, {user.name}. Pantau struktur akademik, akun,
            penilaian, dan ruangan sekolah.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm">
            <Link href="/admin/students">Kelola Siswa</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/scheduling">Jadwal Ruangan</Link>
          </Button>
        </div>
      </div>

      <UpdatesFeed items={feed} isAdmin />

      {/* KPI Summary Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              Siswa &amp; Guru Aktif
            </CardDescription>
            <CardTitle className="text-2xl font-bold font-mono">
              {kpis.activeStudents}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                siswa
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {kpis.activeTeachers} guru aktif &middot; {kpis.pendingTeachers}{" "}
            pendaftaran pending
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <GraduationCap className="h-3.5 w-3.5" />
              Struktur Akademik
            </CardDescription>
            <CardTitle className="text-2xl font-bold font-mono">
              {kpis.totalClassrooms}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                kelas
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {kpis.totalMajors} jurusan &middot; {kpis.totalSubjects} mata
            pelajaran
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <ClipboardCheck className="h-3.5 w-3.5" />
              Tugas &amp; Capaian Akademik
            </CardDescription>
            <CardTitle className="text-2xl font-bold font-mono text-primary">
              {kpis.schoolAverage}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                rata-rata
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {kpis.totalAssignments} tugas terbit &middot; {kpis.submissionRate}%
            pengumpulan
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5" />
              Fasilitas &amp; Ruangan
            </CardDescription>
            <CardTitle className="text-2xl font-bold font-mono">
              {kpis.availableRooms}/{kpis.totalRooms}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Ruangan tersedia &middot; {kpis.activeSchedulesCount} jadwal aktif
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div>
              <CardTitle className="text-base font-semibold">
                Tren Nilai &amp; Pengumpulan Bulanan
              </CardTitle>
              <CardDescription>
                Perkembangan nilai rata-rata sekolah 6 bulan terakhir
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/analytics">
                Analitik Lengkap
                <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <SchoolMonthlyChart data={data.monthlyTrend} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">
              Performa per Jurusan
            </CardTitle>
            <CardDescription>DKV, RPL, MP, AKL, BR</CardDescription>
          </CardHeader>
          <CardContent>
            <MajorGradeComparisonChart
              data={data.majorPerformance}
              label="jurusan"
            />
          </CardContent>
        </Card>
      </div>

      {/* Grade Level Performance & Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">
              Performa per Angkatan
            </CardTitle>
            <CardDescription>Kelas X, XI, dan XII</CardDescription>
          </CardHeader>
          <CardContent>
            <MajorGradeComparisonChart
              data={data.gradePerformance}
              label="angkatan"
            />
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <div>
              <CardTitle className="text-base font-semibold">
                Aktivitas Sistem Terbaru
              </CardTitle>
              <CardDescription>
                Audit log operasi akademik &amp; akun
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/activity-logs">Semua Log</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {data.recentLogs.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Belum ada log aktivitas tercatat.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {data.recentLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">
                        {log.summary}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {log.actor?.name ?? "System"} &middot; {log.action}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {format(log.createdAt, "dd MMM, HH:mm")}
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
