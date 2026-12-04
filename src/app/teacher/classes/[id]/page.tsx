import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Award, CalendarDays, DoorOpen } from "lucide-react";
import { requireTeacher } from "@/lib/session";
import { prisma } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/shared/status-badge";
import { SearchableBlock } from "@/components/shared/searchable-block";

export default async function TeacherClassDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { teacher } = await requireTeacher();
  const { id } = await params;

  const [teaches, isHomeroom] = await Promise.all([
    prisma.teacherAssignment.findFirst({
      where: { teacherId: teacher.id, classroomId: id, isActive: true },
    }),
    prisma.classroom.findFirst({
      where: { id, homeroomTeacherId: teacher.id },
    }),
  ]);
  if (!teaches && !isHomeroom) notFound();

  const currentSemester = await prisma.semester.findFirst({
    where: { isCurrent: true },
    select: { id: true },
  });

  const [classroom, classSchedules] = await Promise.all([
    prisma.classroom.findUnique({
      where: { id },
      include: {
        major: { select: { name: true } },
        students: {
          where: { status: "ACTIVE", user: { deletedAt: null } },
          orderBy: { user: { name: "asc" } },
          select: {
            id: true,
            nis: true,
            interests: true,
            skills: true,
            user: { select: { name: true, email: true } },
            achievements: {
              select: {
                id: true,
                title: true,
                level: true,
                verificationStatus: true,
              },
            },
          },
        },
      },
    }),
    prisma.roomSchedule.findMany({
      where: {
        classroomId: id,
        status: "ACTIVE",
        ...(currentSemester ? { semesterId: currentSemester.id } : {}),
      },
      include: {
        room: { select: { name: true } },
        subject: { select: { name: true } },
        teacher: { include: { user: { select: { name: true } } } },
      },
      orderBy: [{ dayOfWeek: "asc" }, { startMinutes: "asc" }],
    }),
  ]);

  if (!classroom) notFound();

  const sortedStudents = [...classroom.students].sort((a, b) =>
    a.user.name.localeCompare(b.user.name, "id", { sensitivity: "base" })
  );

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/teacher/classes">
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          Kembali ke Kelas
        </Link>
      </Button>

      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight">{classroom.name}</h1>
          {isHomeroom && <Badge>Wali Kelas</Badge>}
        </div>
        <p className="text-sm text-muted-foreground">
          {classroom.major.name} &middot; {sortedStudents.length} siswa aktif
          (urut absen A–Z)
        </p>
      </div>

      {classSchedules.length > 0 ? (
        <div className="rounded-xl border border-border bg-card p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <CalendarDays className="h-4 w-4 text-primary" />
            <span>Jadwal &amp; Ruangan Kelas {classroom.name}</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {classSchedules.map((sc) => {
              const dayName =
                ["", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"][
                  sc.dayOfWeek
                ] ?? `Hari ${sc.dayOfWeek}`;
              return (
                <div
                  key={sc.id}
                  className="rounded-lg border border-border px-3 py-2 text-xs space-y-0.5"
                >
                  <div className="flex items-center justify-between font-semibold">
                    <span>{dayName}</span>
                    <span className="font-mono text-primary">
                      {sc.startTime}–{sc.endTime}
                    </span>
                  </div>
                  <p className="truncate font-medium">
                    {sc.subject?.name ?? sc.title ?? "Pelajaran"}
                  </p>
                  <p className="flex items-center gap-1 text-muted-foreground">
                    <DoorOpen className="h-3 w-3" />
                    <span>{sc.room.name}</span>
                    {sc.teacher?.user.name ? (
                      <span>&middot; {sc.teacher.user.name}</span>
                    ) : null}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      <SearchableBlock placeholder="Cari nama atau NIS siswa...">
      <div className="divide-y divide-border rounded-xl border border-border bg-card">
        {sortedStudents.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            Belum ada siswa terdaftar di kelas ini.
          </p>
        ) : (
          sortedStudents.map((st, idx) => (
            <div
              key={st.id}
              data-search={`${st.user.name} ${st.nis} ${st.user.email}`}
              className="p-4 space-y-2"
            >
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 inline-flex h-6 w-7 shrink-0 items-center justify-center rounded bg-muted font-mono text-xs font-semibold text-muted-foreground">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <p className="font-semibold">{st.user.name}</p>
                    <p className="text-xs text-muted-foreground font-mono">
                      NIS {st.nis} &middot; {st.user.email}
                    </p>
                  </div>
                </div>
                {st.skills ? (
                  <p className="text-xs text-muted-foreground">
                    Keahlian: {st.skills}
                  </p>
                ) : null}
              </div>

              {st.achievements.length > 0 ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  {st.achievements.map((a) => (
                    <span
                      key={a.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-secondary/50 px-2.5 py-1 text-xs"
                    >
                      <Award className="h-3.5 w-3.5 text-primary" />
                      <span>{a.title}</span>
                      <Badge variant="outline">{a.level}</Badge>
                      <StatusBadge value={a.verificationStatus} />
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          ))
        )}
      </div>
      </SearchableBlock>
    </div>
  );
}
