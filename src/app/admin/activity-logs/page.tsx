import { requireSuperAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import {
  SchoolFeedbackInbox,
  type AdminSchoolReportRow,
} from "@/components/admin/school-feedback-inbox";

export default async function AdminSchoolFeedbackPage() {
  await requireSuperAdmin();

  const reports = await prisma.schoolReport.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    include: {
      reporter: {
        select: {
          name: true,
          email: true,
          studentProfile: {
            select: {
              nis: true,
              classroom: { select: { name: true } },
            },
          },
          teacherProfile: {
            select: { nip: true },
          },
        },
      },
      classroom: { select: { name: true } },
      respondedBy: { select: { name: true } },
    },
  });

  const rows: AdminSchoolReportRow[] = reports.map((r) => ({
    id: r.id,
    reporterName: r.reporter.name,
    reporterRole: r.reporterRole,
    reporterIdentity: r.reporter.studentProfile
      ? `NIS ${r.reporter.studentProfile.nis}`
      : r.reporter.teacherProfile?.nip
        ? `NIP ${r.reporter.teacherProfile.nip}`
        : r.reporter.email,
    classroomName:
      r.classroom?.name ?? r.reporter.studentProfile?.classroom?.name ?? null,
    category: r.category,
    title: r.title,
    description: r.description,
    attachmentUrl: r.attachmentUrl,
    attachmentName: r.attachmentName,
    status: r.status,
    adminResponse: r.adminResponse,
    respondedByName: r.respondedBy?.name ?? null,
    respondedAt: r.respondedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
  }));

  return <SchoolFeedbackInbox reports={rows} />;
}
