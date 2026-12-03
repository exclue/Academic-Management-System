import Link from "next/link";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import { ArrowLeft } from "lucide-react";
import { requireSuperAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { StatusBadge } from "@/components/shared/status-badge";
import { StudentEditForm } from "@/components/admin/student-edit-form";

export default async function AdminStudentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireSuperAdmin();
  const { id } = await params;

  const [student, majors, gradeLevels, classrooms] = await Promise.all([
    prisma.student.findUnique({
      where: { id },
      include: {
        user: { select: { name: true, email: true, accountStatus: true } },
        classHistories: {
          orderBy: { recordedAt: "desc" },
          include: {
            academicYear: { select: { name: true } },
            classroom: { select: { name: true } },
            gradeLevel: { select: { code: true } },
            major: { select: { code: true } },
          },
        },
        grades: {
          orderBy: { gradedAt: "desc" },
          take: 10,
          include: {
            assignment: { select: { title: true } },
            subject: { select: { name: true } },
          },
        },
      },
    }),
    prisma.major.findMany({ orderBy: { code: "asc" } }),
    prisma.gradeLevel.findMany({ orderBy: { order: "asc" } }),
    prisma.classroom.findMany({
      where: { isActive: true, academicYear: { isCurrent: true } },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        majorId: true,
        gradeLevelId: true,
        major: { select: { code: true } },
        gradeLevel: { select: { code: true } },
      },
    }),
  ]);

  if (!student) notFound();

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/admin/students">
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          Kembali ke Data Siswa
        </Link>
      </Button>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {student.user.name}
          </h1>
          <p className="text-sm text-muted-foreground">
            {student.user.email} &middot; NIS {student.nis}
          </p>
        </div>
        <StatusBadge value={student.user.accountStatus} />
      </div>

      <StudentEditForm
        studentId={student.id}
        initial={{
          name: student.user.name,
          nis: student.nis,
          nisn: student.nisn ?? "",
          nik: student.nik ?? "",
          majorId: student.majorId,
          gradeLevelId: student.gradeLevelId,
          classroomId: student.classroomId ?? "",
          status: student.status,
          counselingNotes: student.counselingNotes ?? "",
        }}
        majors={majors}
        gradeLevels={gradeLevels}
        classrooms={classrooms.map((c) => ({
          id: c.id,
          name: c.name,
          majorId: c.majorId,
          gradeLevelId: c.gradeLevelId,
          majorCode: c.major.code,
          gradeCode: c.gradeLevel.code,
        }))}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">
              Riwayat Kelas &amp; Tahun Ajaran
            </CardTitle>
            <CardDescription>
              Rekam jejak penempatan dan kenaikan kelas siswa
            </CardDescription>
          </CardHeader>
          <CardContent>
            {student.classHistories.length === 0 ? (
              <p className="text-sm text-muted-foreground">Belum ada riwayat.</p>
            ) : (
              <div className="divide-y divide-border">
                {student.classHistories.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-medium">
                        {h.classroom?.name ?? `${h.gradeLevel.code} ${h.major.code}`}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        TA {h.academicYear.name} {h.notes ? `· ${h.notes}` : ""}
                      </p>
                    </div>
                    <StatusBadge value={h.status} />
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">
              Nilai Terbaru
            </CardTitle>
            <CardDescription>10 penilaian terakhir</CardDescription>
          </CardHeader>
          <CardContent>
            {student.grades.length === 0 ? (
              <p className="text-sm text-muted-foreground">Belum ada nilai.</p>
            ) : (
              <div className="divide-y divide-border">
                {student.grades.map((g) => (
                  <div
                    key={g.id}
                    className="flex items-center justify-between py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-medium">
                        {g.assignment?.title ?? g.assignmentTitle ?? "Tugas"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {g.subject.name} &middot;{" "}
                        {format(g.gradedAt, "dd MMM yyyy")}
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-primary">
                      {g.finalScore}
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
