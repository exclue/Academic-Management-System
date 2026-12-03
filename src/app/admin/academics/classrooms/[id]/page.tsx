import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Users } from "lucide-react";
import { requireSuperAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ClassroomStudentsManager } from "@/components/admin/classroom-students-manager";
import { HomeroomBadge } from "@/components/shared/homeroom-badge";
import { ClassTeachingMatrix } from "@/components/admin/class-teaching-matrix";

export default async function AdminClassroomDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireSuperAdmin();
  const { id } = await params;

  const [classroom, unassignedStudents, allClassrooms, subjects, teachers] =
    await Promise.all([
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
        OR: [
          { classroomId: null },
          { classroom: { academicYear: { isCurrent: false } } },
        ],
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
    prisma.subject.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true, majorId: true },
    }),
    prisma.teacher.findMany({
      where: { user: { accountStatus: "ACTIVE", deletedAt: null } },
      select: { id: true, user: { select: { name: true } } },
    }),
  ]);

  if (!classroom) notFound();

  const siblingClasses = allClassrooms.filter(
    (c) => c.id !== classroom.id && c.gradeLevel.code === classroom.gradeLevel.code
  );
  const teachingRows = await prisma.teacherAssignment.findMany({
    where: {
      isActive: true,
      classroomId: { in: [classroom.id, ...siblingClasses.map((c) => c.id)] },
    },
    select: { classroomId: true, subjectId: true, teacherId: true },
  });
  const currentTeaching: Record<string, string> = {};
  for (const r of teachingRows) {
    if (r.classroomId === classroom.id && !currentTeaching[r.subjectId]) {
      currentTeaching[r.subjectId] = r.teacherId;
    }
  }
  const classSubjects = subjects.filter(
    (x) => x.majorId === null || x.majorId === classroom.major.id
  );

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
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {classroom.homeroomTeacher ? (
              <>
                <HomeroomBadge size="md" />
                <Link
                  href={`/admin/teachers/${classroom.homeroomTeacher.id}`}
                  className="text-sm font-semibold text-foreground underline-offset-4 hover:underline"
                >
                  {classroom.homeroomTeacher.user.name}
                </Link>
              </>
            ) : (
              <span className="rounded-full border border-dashed border-border px-2.5 py-1 text-xs font-medium text-foreground/80">
                Belum ada Wali Kelas
              </span>
            )}
          </div>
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

      <ClassTeachingMatrix
        classroomId={classroom.id}
        classroomName={classroom.name}
        subjects={classSubjects.map((x) => ({ id: x.id, code: x.code, name: x.name }))}
        teachers={teachers
          .map((t) => ({ id: t.id, name: t.user.name }))
          .sort((a, b) => a.name.localeCompare(b.name, "id"))}
        current={currentTeaching}
        siblings={siblingClasses.map((c) => ({ id: c.id, name: c.name }))}
        siblingTeachings={teachingRows.filter((r) => r.classroomId !== classroom.id)}
      />
    </div>
  );
}
