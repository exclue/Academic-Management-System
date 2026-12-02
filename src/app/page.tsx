import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Building2,
  ClipboardCheck,
  GraduationCap,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/shared/logo";
import { getCurrentSession, getHomePathForRole } from "@/lib/session";

export default async function HomePage() {
  let dashboardHref: string | null = null;
  try {
    const session = await getCurrentSession();
    if (session?.user) {
      dashboardHref = session.user.mustChangePassword
        ? "/change-password"
        : getHomePathForRole(session.user.role);
    }
  } catch {
    // Render public landing page cleanly if DB is not yet initialized
  }

  const pillars = [
    {
      icon: GraduationCap,
      title: "Portal Siswa",
      description:
        "Pantau tugas per kelas, unggah pekerjaan, lihat buku nilai digital, catat prestasi non-akademik, dan cek jadwal pelajaran serta ruangan.",
    },
    {
      icon: ClipboardCheck,
      title: "Portal Guru",
      description:
        "Distribusikan tugas ke banyak kelas sekaligus, lakukan bulk grading, kelola buku nilai digital (ekspor Excel & PDF), dan pantau performa kelas.",
    },
    {
      icon: Building2,
      title: "Super Admin & Ruangan",
      description:
        "Kelola jurusan DKV, RPL, MP, AKL, BR, tahun ajaran & kenaikan kelas, persetujuan guru, serta penjadwalan ruangan interaktif anti-bentrok.",
    },
  ];

  const highlights = [
    {
      icon: BookOpen,
      title: "Buku Nilai Terintegrasi",
      description:
        "Kolom penilaian muncul otomatis setiap tugas dibuat, lengkap dengan bobot penilaian adil dan riwayat perubahan nilai.",
    },
    {
      icon: BarChart3,
      title: "Analitik Berbasis Data Nyata",
      description:
        "Perbandingan performa antarjurusan, tingkat ketepatan waktu, dan indikator awal siswa yang membutuhkan pendampingan BK.",
    },
    {
      icon: Users,
      title: "Promosi Kelas & Arsip Alumni",
      description:
        "Kenaikan kelas terstruktur dari X ke XI, XI ke XII, hingga kelulusan alumni tanpa menghapus rekam jejak nilai semester sebelumnya.",
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-card/90 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo href="/" subtitle="School Academic Platform" />
          <div className="flex items-center gap-2.5">
            {dashboardHref ? (
              <Button asChild size="sm">
                <Link href={dashboardHref}>
                  Buka Portal
                  <ArrowRight className="ml-1.5 h-4 w-4" />
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/register">Daftar Guru</Link>
                </Button>
                <Button asChild size="sm">
                  <Link href="/login">Masuk</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" />
              Sistem Manajemen Akademik Sekolah Terpadu
            </div>
            <h1 className="mt-6 text-4xl font-bold tracking-tight text-foreground sm:text-5xl leading-[1.15]">
              Digitalisasi tugas, penilaian, buku nilai, dan penjadwalan sekolah.
            </h1>
            <p className="mt-5 text-base leading-relaxed text-muted-foreground sm:text-lg">
              Academic Management System menggantikan buku nilai fisik dan lembar
              tugas manual dengan alur kerja terstruktur untuk Siswa, Guru, dan
              Super Admin—transparan, aman, dan tersimpan rapi lintas semester.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              {dashboardHref ? (
                <Button asChild size="lg">
                  <Link href={dashboardHref}>
                    Masuk ke Dashboard
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
              ) : (
                <>
                  <Button asChild size="lg">
                    <Link href="/login">
                      Masuk ke Akun Sekolah
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="lg">
                    <Link href="/register">Pendaftaran Mandiri Guru</Link>
                  </Button>
                </>
              )}
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              Catatan: Akun siswa dibuat secara resmi oleh Super Admin sekolah
              dengan password sementara yang wajib diganti saat login pertama.
            </p>
          </div>
        </section>

        <section className="border-t border-border bg-secondary/50 py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-12">
            <div className="grid gap-6 md:grid-cols-3">
              {pillars.map((item) => (
                <div
                  key={item.title}
                  className="rounded-xl border border-border bg-card p-6"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                    <item.icon className="h-5 w-5" />
                  </div>
                  <h2 className="mt-4 text-base font-semibold">{item.title}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid gap-6 md:grid-cols-3 pt-4 border-t border-border">
              {highlights.map((item) => (
                <div key={item.title} className="space-y-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <item.icon className="h-4 w-4 text-primary" />
                    <span>{item.title}</span>
                  </div>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-card py-7">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 px-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:px-6">
          <Logo href="/" subtitle="Academic Management System" />
          <p>Platform Manajemen Akademik Sekolah &middot; Student, Teacher &amp; Super Admin</p>
        </div>
      </footer>
    </div>
  );
}
