import { requireStudent } from "@/lib/session";
import { prisma } from "@/lib/db";
import { SchoolReportPortal } from "@/components/shared/school-report-portal";

export default async function StudentReportsPage() {
  const { user, student } = await requireStudent();

  const reports = await prisma.schoolReport.findMany({
    where: { reporterUserId: user.id },
    orderBy: { createdAt: "desc" },
  });

  return (
    <SchoolReportPortal
      portalHeading="Laporan Sekolah & Bimbingan BK"
      portalDescription="Ajukan sesi bimbingan dengan guru BK, laporkan kondisi lingkungan sekolah, atau sampaikan kendala akademik."
      reporterName={user.name}
      reporterMeta={`Siswa · NIS ${student.nis}`}
      classroomName={student.classroom?.name ?? null}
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
