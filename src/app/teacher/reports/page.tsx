import { requireTeacher } from "@/lib/session";
import { prisma } from "@/lib/db";
import { SchoolReportPortal } from "@/components/shared/school-report-portal";

export default async function TeacherReportsPage() {
  const { user, teacher } = await requireTeacher();

  const reports = await prisma.schoolReport.findMany({
    where: { reporterUserId: user.id },
    orderBy: { createdAt: "desc" },
  });

  return (
    <SchoolReportPortal
      portalHeading="Laporan Lingkungan Sekolah & Akademik"
      portalDescription="Laporkan kondisi lingkungan sekolah, kendala fasilitas kelas, rujukan bimbingan BK siswa, atau masalah akademik."
      reporterName={user.name}
      reporterMeta={teacher.nip ? `Guru · NIP ${teacher.nip}` : `Guru · ${user.email}`}
      reports={reports.map((r) => ({
        id: r.id,
        category: r.category,
        title: r.title,
        description: r.description,
        attachmentUrl: r.attachmentUrl,
        attachmentName: r.attachmentName,
        status: r.status,
        adminResponse: r.adminResponse,
        respondedAt: r.respondedAt?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
      }))}
    />
  );
}
