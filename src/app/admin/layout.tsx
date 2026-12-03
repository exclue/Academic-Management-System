import { requireSuperAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { AmsShell, type AmsNavItem } from "@/components/shared/ams-shell";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = await requireSuperAdmin();

  const [pendingTeachers, pendingAchievements, openReports, unreadNotifs] =
    await Promise.all([
      prisma.teacherRegistration.count({ where: { status: "PENDING" } }),
      prisma.achievement.count({ where: { verificationStatus: "PENDING" } }),
      prisma.schoolReport.count({ where: { status: "OPEN" } }),
      prisma.notification.count({ where: { userId: user.id, isRead: false } }),
    ]);

  const navItems: AmsNavItem[] = [
    { label: "Dashboard", href: "/admin/dashboard", icon: "dashboard" },
    { label: "Data Siswa", href: "/admin/students", icon: "students" },
    {
      label: "Manajemen Guru",
      href: "/admin/teachers",
      icon: "teachers",
      badgeCount: pendingTeachers,
    },
    { label: "Jurusan & Kelas", href: "/admin/academics", icon: "academics" },
    {
      label: "Tahun Ajaran",
      href: "/admin/academic-years",
      icon: "history",
    },
    { label: "Data Ruangan", href: "/admin/rooms", icon: "rooms" },
    {
      label: "Penjadwalan Ruangan",
      href: "/admin/scheduling",
      icon: "schedule",
    },
    {
      label: "Verifikasi Prestasi",
      href: "/admin/achievements",
      icon: "achievements",
      badgeCount: pendingAchievements,
    },
    { label: "Analitik Sekolah", href: "/admin/analytics", icon: "analytics" },
    { label: "Laporan Sekolah", href: "/admin/reports", icon: "reports" },
    { label: "Pengumuman", href: "/admin/announcements", icon: "announcements" },
    {
      label: "Laporan Siswa & Guru",
      href: "/admin/activity-logs",
      icon: "logs",
      badgeCount: openReports,
    },
    {
      label: "Notifikasi",
      href: "/admin/notifications",
      icon: "notifications",
      badgeCount: unreadNotifs,
    },
    { label: "Pengaturan Sekolah", href: "/admin/settings", icon: "settings" },
  ];

  return (
    <AmsShell
      role="SUPER_ADMIN"
      portalLabel="Super Admin Sekolah"
      homeHref="/admin/dashboard"
      profileHref="/admin/settings"
      notificationsHref="/admin/notifications"
      unreadCount={unreadNotifs}
      user={{
        name: user.name,
        email: user.email,
        image: user.image,
        subtitle: "Administrator Sistem",
      }}
      navItems={navItems}
    >
      {children}
    </AmsShell>
  );
}
