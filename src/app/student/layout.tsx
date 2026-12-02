import { requireStudent } from "@/lib/session";
import { prisma } from "@/lib/db";
import { AmsShell, type AmsNavItem } from "@/components/shared/ams-shell";

export default async function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, student } = await requireStudent();

  const unreadCount = await prisma.notification.count({
    where: { userId: user.id, isRead: false },
  });

  const navItems: AmsNavItem[] = [
    { label: "Dashboard", href: "/student/dashboard", icon: "dashboard" },
    { label: "Tugas Saya", href: "/student/assignments", icon: "assignments" },
    { label: "Buku Nilai", href: "/student/grades", icon: "grades" },
    { label: "Analitik Akademik", href: "/student/analytics", icon: "analytics" },
    {
      label: "Prestasi Non-Akademik",
      href: "/student/achievements",
      icon: "achievements",
    },
    { label: "Jadwal Sekolah", href: "/student/schedule", icon: "schedule" },
    { label: "Riwayat Akademik", href: "/student/history", icon: "history" },
    { label: "Laporan & BK", href: "/student/reports", icon: "logs" },
    {
      label: "Notifikasi",
      href: "/student/notifications",
      icon: "notifications",
      badgeCount: unreadCount,
    },
    { label: "Profil Saya", href: "/student/profile", icon: "profile" },
  ];

  const subtitle = `${student.classroom?.name ?? student.gradeLevel.code} · ${student.major.code}`;

  return (
    <AmsShell
      role="STUDENT"
      portalLabel="Portal Siswa"
      homeHref="/student/dashboard"
      profileHref="/student/profile"
      notificationsHref="/student/notifications"
      unreadCount={unreadCount}
      user={{
        name: user.name,
        email: `NIS ${student.nis}`,
        image: user.image,
        subtitle,
      }}
      navItems={navItems}
    >
      {children}
    </AmsShell>
  );
}
