import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireSuperAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { HomeroomBadge } from "@/components/shared/homeroom-badge";
import { TeacherAssignmentManager } from "@/components/admin/teacher-assignment-manager";

export default async function AdminTeacherDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireSuperAdmin();
  const { id } = await params;

  const [teacher, subjects, classrooms, currentYear] = await Promise.all([
    prisma.teacher.findUnique({
      where: { id },
      include: {
        user: { select: { name: true, email: true } },
        homeroomClasses: {
          where: { isActive: true, academicYear: { isCurrent: true } },
          orderBy: { name: "asc" },
          select: {
            id: true,
            name: true,
            academicYear: { select: { name: true } },
          },
        },
        teacherAssignments: {
          where: {
            isActive: true,
            academicYear: { isCurrent: true },
            classroom: { isActive: true },
          },
          orderBy: [
            { subject: { name: "asc" } },
            { classroom: { name: "asc" } },
          ],
          include: {
            subject: { select: { id: true, name: true } },
            classroom: { select: { id: true, name: true } },
            academicYear: { select: { id: true, name: true } },
          },
        },
      },
    }),
    prisma.subject.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.classroom.findMany({
      where: { isActive: true, academicYear: { isCurrent: true } },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        major: { select: { code: true } },
        homeroomTeacherId: true,
        homeroomTeacher: {
          select: { user: { select: { name: true } } },
        },
      },
    }),
    prisma.academicYear.findFirst({ where: { isCurrent: true } }),
  ]);

  if (!teacher) notFound();

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/admin/teachers">
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          Kembali ke Manajemen Guru
        </Link>
      </Button>

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight">
            {teacher.user.name}
          </h1>
          {teacher.homeroomClasses.map((hc) => (
            <HomeroomBadge key={hc.id} classroomName={hc.name} size="lg" />
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          {teacher.user.email}
          {teacher.nip ? ` · NIP ${teacher.nip}` : ""}
          {teacher.lastEducation ? ` · ${teacher.lastEducation}` : ""}
        </p>
      </div>

      <TeacherAssignmentManager
        teacherId={teacher.id}
        academicYearId={currentYear?.id ?? ""}
        homeroomClasses={teacher.homeroomClasses.map((hc) => ({
          id: hc.id,
          name: hc.name,
          academicYearName: hc.academicYear.name,
        }))}
        assignments={teacher.teacherAssignments.map((a) => ({
          id: a.id,
          subjectId: a.subject.id,
          subjectName: a.subject.name,
          classroomId: a.classroom.id,
          classroomName: a.classroom.name,
          academicYearId: a.academicYear.id,
          academicYearName: a.academicYear.name,
        }))}
        subjects={subjects.map((s) => ({ id: s.id, name: s.name, code: s.code }))}
        classrooms={classrooms.map((c) => ({
          id: c.id,
          name: c.name,
          majorCode: c.major.code,
          homeroomTeacherId: c.homeroomTeacherId,
          homeroomTeacherName: c.homeroomTeacher?.user.name ?? null,
        }))}
      />
    </div>
  );
}
