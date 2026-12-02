import { requireTeacher } from "@/lib/session";
import { prisma } from "@/lib/db";
import { AmsShell, type AmsNavItem } from "@/components/shared/ams-shell";

export default async function TeacherLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, teacher } = await requireTeacher();

  const [pendingGradingCount, unreadNotifs] = await Promise.all([
    prisma.submission.count({
      where: {
        assignment: { teacherId: teacher.id },
        status: { in: ["SUBMITTED", "LATE_SUBMITTED"] },
      },
    }),
    prisma.notification.count({ where: { userId: user.id, isRead: false } }),
  ]);

  const navItems: AmsNavItem[] = [
    { label: "Dashboard", href: "/teacher/dashboard", icon: "dashboard" },
    { label: "Tugas & Materi", href: "/teacher/assignments", icon: "assignments" },
    {
      label: "Penilaian & Grading",
      href: "/teacher/submissions",
      icon: "logs",
      badgeCount: pendingGradingCount,
    },
    { label: "Buku Nilai Digital", href: "/teacher/gradebook", icon: "grades" },
    { label: "Analitik Kelas", href: "/teacher/analytics", icon: "analytics" },
    { label: "Kelas & Siswa", href: "/teacher/classes", icon: "classes" },
    { label: "Jadwal Mengajar", href: "/teacher/schedule", icon: "schedule" },
    {
      label: "Pengumuman Kelas",
      href: "/teacher/announcements",
      icon: "announcements",
    },
    { label: "Laporan Sekolah", href: "/teacher/reports", icon: "reports" },
    {
      label: "Notifikasi",
      href: "/teacher/notifications",
      icon: "notifications",
      badgeCount: unreadNotifs,
    },
    { label: "Profil Guru", href: "/teacher/profile", icon: "profile" },
  ];

  return (
    <AmsShell
      role="TEACHER"
      portalLabel="Portal Guru"
      homeHref="/teacher/dashboard"
      profileHref="/teacher/profile"
      notificationsHref="/teacher/notifications"
      unreadCount={unreadNotifs}
      user={{
        name: user.name,
        email: user.email,
        image: user.image,
        subtitle: teacher.specialtySubjects ?? "Tenaga Pendidik",
      }}
      navItems={navItems}
    >
      {children}
    </AmsShell>
  );
}
