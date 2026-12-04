import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { requireStudent } from "@/lib/session";
import { prisma } from "@/lib/db";
import { toProtectedFileUrl } from "@/lib/file-url";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default async function StudentViewTeacherProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { student } = await requireStudent();
  const { id } = await params;

  if (!student.classroomId) notFound();

  // Security check: student can ONLY view profiles of teachers assigned to or homeroom of their classroom
  const [teachesStudent, homeroomMatch] = await Promise.all([
    prisma.teacherAssignment.findFirst({
      where: {
        teacherId: id,
        classroomId: student.classroomId,
        isActive: true,
      },
    }),
    prisma.classroom.findFirst({
      where: {
        id: student.classroomId,
        homeroomTeacherId: id,
      },
      select: { id: true, name: true },
    }),
  ]);

  if (!teachesStudent && !homeroomMatch) notFound();

  const currentSemester = await prisma.semester.findFirst({
    where: { isCurrent: true },
    select: { id: true },
  });

  const [teacher, teacherSchedules] = await Promise.all([
    prisma.teacher.findUnique({
      where: { id },
      include: {
        user: { select: { name: true, email: true, image: true } },
        teacherAssignments: {
          where: {
            classroomId: student.classroomId,
            isActive: true,
            academicYear: { isCurrent: true },
          },
          include: { subject: { select: { name: true } } },
        },
      },
    }),
    prisma.roomSchedule.findMany({
      where: {
        classroomId: student.classroomId,
        teacherId: id,
        status: "ACTIVE",
        ...(currentSemester ? { semesterId: currentSemester.id } : {}),
      },
      include: {
        room: { select: { name: true } },
        subject: { select: { name: true } },
      },
      orderBy: [{ dayOfWeek: "asc" }, { startMinutes: "asc" }],
    }),
  ]);

  if (!teacher) notFound();

  const taughtSubjects = teacher.teacherAssignments.map((ta) => ta.subject.name);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/student/profile">
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          Kembali ke Profil
        </Link>
      </Button>

      <Card>
        <CardHeader className="flex flex-row items-center gap-4">
          <Avatar className="h-14 w-14 border border-border">
            {teacher.user.image ? (
              <AvatarImage
                src={toProtectedFileUrl(teacher.user.image)}
                alt={teacher.user.name}
              />
            ) : null}
            <AvatarFallback className="bg-primary/15 text-primary font-semibold">
              {teacher.user.name
                .split(" ")
                .filter(Boolean)
                .slice(0, 2)
                .map((p) => p[0]?.toUpperCase() ?? "")
                .join("")}
            </AvatarFallback>
          </Avatar>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-xl">{teacher.user.name}</CardTitle>
              {homeroomMatch && (
                <Badge variant="secondary" className="gap-1">
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                  Wali Kelas {homeroomMatch.name}
                </Badge>
              )}
            </div>
            <CardDescription>
              {taughtSubjects.length > 0
                ? `Mengajar: ${taughtSubjects.join(", ")}`
                : "Wali Kelas Binaan"}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p>
            <span className="text-muted-foreground">Email: </span>
            {teacher.user.email}
          </p>
          {teacher.nip ? (
            <p>
              <span className="text-muted-foreground">NIP: </span>
              {teacher.nip}
            </p>
          ) : null}
          {teacher.lastEducation ? (
            <p>
              <span className="text-muted-foreground">Pendidikan: </span>
              {teacher.lastEducation}
            </p>
          ) : null}
          {teacher.yearsExperience !== null ? (
            <p>
              <span className="text-muted-foreground">Pengalaman: </span>
              {teacher.yearsExperience} tahun
            </p>
          ) : null}
          {teacherSchedules.length > 0 ? (
            <div className="border-t border-border pt-3">
              <p className="text-xs font-semibold uppercase text-muted-foreground">
                Jadwal di Kelas Anda
              </p>
              <div className="mt-2 space-y-1.5">
                {teacherSchedules.map((sc) => {
                  const dayName =
                    ["", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"][
                      sc.dayOfWeek
                    ] ?? `Hari ${sc.dayOfWeek}`;
                  return (
                    <div
                      key={sc.id}
                      className="flex items-center justify-between rounded-md border border-border px-3 py-1.5 text-xs"
                    >
                      <span>
                        {dayName} · {sc.subject?.name ?? sc.title ?? "Mengajar"} ({sc.room.name})
                      </span>
                      <span className="font-mono font-semibold text-primary">
                        {sc.startTime}–{sc.endTime}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
          {teacher.bio ? (
            <div className="border-t border-border pt-3">
              <p className="text-xs font-semibold uppercase text-muted-foreground">
                Tentang Guru
              </p>
              <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                {teacher.bio}
              </p>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
