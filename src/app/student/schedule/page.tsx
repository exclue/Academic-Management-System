import { CalendarDays } from "lucide-react";
import { requireStudent } from "@/lib/session";
import { prisma } from "@/lib/db";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/empty-state";

const DAYS = ["", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];

export default async function StudentSchedulePage() {
  const { student } = await requireStudent();

  const schedules = student.classroomId
    ? await prisma.roomSchedule.findMany({
        where: { classroomId: student.classroomId, status: "ACTIVE" },
        include: {
          room: { select: { name: true, floor: true } },
          subject: { select: { name: true } },
          teacher: { include: { user: { select: { name: true } } } },
        },
        orderBy: [{ dayOfWeek: "asc" }, { startMinutes: "asc" }],
      })
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Jadwal Pelajaran, Ujian &amp; Kegiatan
        </h1>
        <p className="text-sm text-muted-foreground">
          Jadwal resmi kelas {student.classroom?.name ?? "Anda"} beserta lokasi
          ruangan.
        </p>
      </div>

      {schedules.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="Belum ada jadwal kelas"
          description="Jadwal pelajaran, ujian, atau kegiatan sekolah akan muncul setelah dijadwalkan."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {schedules.map((s) => (
            <div
              key={s.id}
              className="rounded-xl border border-border bg-card p-4 space-y-2"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Badge variant="secondary">{DAYS[s.dayOfWeek]}</Badge>
                  <Badge variant="outline">{s.scheduleType}</Badge>
                </div>
                <span className="font-mono text-xs font-semibold text-primary">
                  {s.startTime} – {s.endTime}
                </span>
              </div>
              <h3 className="font-semibold">
                {s.subject?.name ?? s.title ?? "Kegiatan Kelas"}
              </h3>
              <p className="text-xs text-muted-foreground">
                Ruangan: {s.room.name}
                {s.teacher ? ` · ${s.teacher.user.name}` : ""}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
