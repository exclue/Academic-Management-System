import { CalendarDays } from "lucide-react";
import { requireTeacher } from "@/lib/session";
import { prisma } from "@/lib/db";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/empty-state";

const DAYS = ["", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];

export default async function TeacherSchedulePage() {
  const { teacher } = await requireTeacher();

  const schedules = await prisma.roomSchedule.findMany({
    where: { teacherId: teacher.id, status: "ACTIVE" },
    include: {
      room: { select: { name: true, floor: true } },
      classroom: { select: { name: true } },
      subject: { select: { name: true } },
    },
    orderBy: [{ dayOfWeek: "asc" }, { startMinutes: "asc" }],
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Jadwal Mengajar</h1>
        <p className="text-sm text-muted-foreground">
          Jadwal kelas, mata pelajaran, dan lokasi ruangan yang ditetapkan
          sekolah.
        </p>
      </div>

      {schedules.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="Belum ada jadwal mengajar"
          description="Jadwal ruangan akan tampil di sini setelah diatur oleh Super Admin."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {schedules.map((s) => (
            <div
              key={s.id}
              className="rounded-xl border border-border bg-card p-4 space-y-2"
            >
              <div className="flex items-center justify-between">
                <Badge variant="secondary">{DAYS[s.dayOfWeek]}</Badge>
                <span className="font-mono text-xs font-semibold text-primary">
                  {s.startTime} – {s.endTime}
                </span>
              </div>
              <h3 className="font-semibold">
                {s.subject?.name ?? s.title ?? "Mengajar"}
              </h3>
              <p className="text-xs text-muted-foreground">
                Kelas {s.classroom.name} &middot; {s.room.name}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
