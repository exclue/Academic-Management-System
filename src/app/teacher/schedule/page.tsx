import { CalendarDays, DoorOpen } from "lucide-react";
import { requireTeacher } from "@/lib/session";
import { prisma } from "@/lib/db";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/empty-state";

const DAYS = ["", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
const FLOOR_LABEL: Record<string, string> = {
  FLOOR_1: "Lt. 1",
  FLOOR_2: "Lt. 2",
  FLOOR_3: "Lt. 3",
};

export default async function TeacherSchedulePage() {
  const { teacher } = await requireTeacher();

  const [currentSemester, assignments] = await Promise.all([
    prisma.semester.findFirst({
      where: { isCurrent: true },
      include: { academicYear: { select: { name: true } } },
    }),
    prisma.teacherAssignment.findMany({
      where: {
        teacherId: teacher.id,
        isActive: true,
        academicYear: { isCurrent: true },
        classroom: { isActive: true },
      },
      select: { classroomId: true, subjectId: true },
    }),
  ]);

  const schedules = await prisma.roomSchedule.findMany({
    where: {
      status: "ACTIVE",
      ...(currentSemester ? { semesterId: currentSemester.id } : {}),
      classroom: { isActive: true, academicYear: { isCurrent: true } },
      OR: [
        { teacherId: teacher.id },
        ...assignments.map((a) => ({
          classroomId: a.classroomId,
          subjectId: a.subjectId,
          teacherId: null,
        })),
      ],
    },
    include: {
      room: { select: { name: true, floor: true } },
      classroom: { select: { name: true } },
      subject: { select: { name: true } },
    },
    orderBy: [{ dayOfWeek: "asc" }, { startMinutes: "asc" }],
  });

  const byDay = new Map<number, typeof schedules>();
  for (const s of schedules) {
    const arr = byDay.get(s.dayOfWeek) ?? [];
    arr.push(s);
    byDay.set(s.dayOfWeek, arr);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Jadwal Mengajar</h1>
        <p className="text-sm text-muted-foreground">
          Jadwal kelas, mata pelajaran, dan ruangan{" "}
          {currentSemester
            ? `(${currentSemester.academicYear.name} · Semester ${currentSemester.name})`
            : ""}{" "}
          yang terintegrasi dari penjadwalan sekolah.
        </p>
      </div>

      {schedules.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="Belum ada jadwal mengajar"
          description="Jadwal ruangan akan tampil di sini setelah diatur oleh Super Admin pada menu Penjadwalan Ruangan."
        />
      ) : (
        <div className="space-y-5">
          {[1, 2, 3, 4, 5, 6].map((dayNum) => {
            const items = byDay.get(dayNum);
            if (!items || items.length === 0) return null;
            return (
              <section key={dayNum} className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">{DAYS[dayNum]}</Badge>
                  <span className="text-xs text-muted-foreground">
                    {items.length} sesi
                  </span>
                </div>
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {items.map((s) => (
                    <div
                      key={s.id}
                      className="space-y-2 rounded-xl border border-border bg-card p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="outline">{s.classroom.name}</Badge>
                        <span className="font-mono text-xs font-semibold text-primary">
                          {s.startTime} – {s.endTime}
                        </span>
                      </div>
                      <h3 className="font-semibold">
                        {s.subject?.name ?? s.title ?? "Mengajar"}
                      </h3>
                      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <DoorOpen className="h-3.5 w-3.5" />
                        <span>
                          {s.room.name} ({FLOOR_LABEL[s.room.floor] ?? s.room.floor})
                        </span>
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
