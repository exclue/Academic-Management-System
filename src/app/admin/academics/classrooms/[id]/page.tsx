import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ShieldCheck, Users } from "lucide-react";
import { requireSuperAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ClassroomStudentsManager } from "@/components/admin/classroom-students-manager";

export default async function AdminClassroomDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireSuperAdmin();
  const { id } = await params;

  const [classroom, unassignedStudents, allClassrooms] = await Promise.all([
    prisma.classroom.findUnique({
      where: { id },
      include: {
        major: { select: { id: true, code: true, name: true } },
        gradeLevel: { select: { id: true, code: true, name: true } },
        academicYear: { select: { id: true, name: true } },
        homeroomTeacher: {
          select: {
            id: true,
            user: { select: { name: true } },
          },
        },
        students: {
          where: { user: { deletedAt: null } },
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                accountStatus: true,
              },
            },
          },
        },
      },
    }),
    prisma.student.findMany({
      where: {
        classroomId: null,
        status: "ACTIVE",
        user: { deletedAt: null },
      },
      include: {
        user: { select: { name: true } },
        major: { select: { code: true } },
        gradeLevel: { select: { code: true } },
      },
    }),
    prisma.classroom.findMany({
      where: { isActive: true, academicYear: { isCurrent: true } },
      orderBy: { name: "asc" },
      include: {
        major: { select: { code: true } },
        gradeLevel: { select: { code: true } },
      },
    }),
  ]);

  if (!classroom) notFound();

  const sortedStudents = [...classroom.students].sort((a, b) =>
    a.user.name.localeCompare(b.user.name, "id", { sensitivity: "base" })
  );

  const sortedUnassigned = [...unassignedStudents].sort((a, b) =>
    a.user.name.localeCompare(b.user.name, "id", { sensitivity: "base" })
  );

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/admin/academics">
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          Kembali ke Jurusan &amp; Kelas
        </Link>
      </Button>

      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">
              Kelas {classroom.name}
            </h1>
            <Badge variant="secondary">{classroom.major.code}</Badge>
            <Badge variant="outline">Tingkat {classroom.gradeLevel.code}</Badge>
            <Badge variant="outline">TA {classroom.academicYear.name}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Jurusan {classroom.major.name} &middot;{" "}
            <span className="inline-flex items-center gap-1">
              <Users className="h-3.5 w-3.5" />
              {sortedStudents.length} / {classroom.capacity} siswa
            </span>
          </p>
          <p className="text-xs text-muted-foreground flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" />
            Wali Kelas:{" "}
            {classroom.homeroomTeacher ? (
              <Link
                href={`/admin/teachers/${classroom.homeroomTeacher.id}`}
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                {classroom.homeroomTeacher.user.name}
              </Link>
            ) : (
              <span>Belum ditetapkan</span>
            )}
          </p>
        </div>
      </div>

      <ClassroomStudentsManager
        classroom={{
          id: classroom.id,
          name: classroom.name,
          majorId: classroom.major.id,
          majorCode: classroom.major.code,
          gradeLevelId: classroom.gradeLevel.id,
          gradeCode: classroom.gradeLevel.code,
        }}
        students={sortedStudents.map((s) => ({
          id: s.id,
          userId: s.user.id,
          name: s.user.name,
          email: s.user.email,
          nis: s.nis,
          nisn: s.nisn,
          status: s.status,
          accountStatus: s.user.accountStatus,
        }))}
        unassignedStudents={sortedUnassigned.map((u) => ({
          id: u.id,
          name: u.user.name,
          nis: u.nis,
          majorCode: u.major.code,
          gradeCode: u.gradeLevel.code,
        }))}
        allClassrooms={allClassrooms.map((c) => ({
          id: c.id,
          name: c.name,
          majorCode: c.major.code,
          gradeCode: c.gradeLevel.code,
        }))}
      />
    </div>
  );
}
