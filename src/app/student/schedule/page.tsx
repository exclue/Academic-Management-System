import { requireStudent } from "@/lib/session";
import { prisma } from "@/lib/db";
import {
  StudentScheduleView,
  type StudentScheduleItem,
} from "@/components/student/student-schedule-view";

export default async function StudentSchedulePage() {
  const { student } = await requireStudent();

  // Jadwal semua kelas di semester berjalan, supaya siswa bisa melihat ruangan kelas lain
  const currentSemester = await prisma.semester.findFirst({
    where: { isCurrent: true },
    select: { id: true },
  });

  const schedules = await prisma.roomSchedule.findMany({
    where: {
      status: "ACTIVE",
      ...(currentSemester ? { semesterId: currentSemester.id } : {}),
    },
    include: {
      room: { select: { name: true, floor: true } },
      classroom: { select: { id: true, name: true } },
      subject: { select: { name: true } },
      teacher: { include: { user: { select: { name: true } } } },
    },
    orderBy: [{ dayOfWeek: "asc" }, { startMinutes: "asc" }],
  });

  const items: StudentScheduleItem[] = schedules.map((s) => ({
    id: s.id,
    dayOfWeek: s.dayOfWeek,
    startTime: s.startTime,
    endTime: s.endTime,
    startMinutes: s.startMinutes,
    endMinutes: s.endMinutes,
    roomName: s.room.name,
    floor: s.room.floor,
    classroomId: s.classroom.id,
    classroomName: s.classroom.name,
    subjectName: s.subject?.name ?? null,
    title: s.title,
    scheduleType: s.scheduleType,
    teacherName: s.teacher?.user.name ?? null,
  }));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Jadwal &amp; Ruangan</h1>
        <p className="text-sm text-muted-foreground">
          Lihat jadwal kelas {student.classroom?.name ?? "Anda"} dan ruangan yang
          dipakai kelas lain.
        </p>
      </div>
      <StudentScheduleView
        items={items}
        myClassroomId={student.classroomId}
        myClassroomName={student.classroom?.name ?? null}
      />
    </div>
  );
}
