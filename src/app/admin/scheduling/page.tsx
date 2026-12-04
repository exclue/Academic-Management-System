import { requireSuperAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import {
  RoomSchedulingBoard,
  type ScheduleBoardItem,
  type ScheduleHistoryLog,
} from "@/components/admin/room-scheduling-board";

export default async function AdminRoomSchedulingPage() {
  await requireSuperAdmin();

  const currentSemester = await prisma.semester.findFirst({
    where: { isCurrent: true },
    select: { id: true },
  });

  const [
    rooms,
    classrooms,
    subjects,
    teachers,
    schedules,
    historyLogs,
    teachings,
  ] = await Promise.all([
    prisma.schoolRoom.findMany({
      orderBy: [{ floor: "asc" }, { code: "asc" }],
    }),
    prisma.classroom.findMany({
      where: { isActive: true, academicYear: { isCurrent: true } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.subject.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.teacher.findMany({
      where: { user: { accountStatus: "ACTIVE", deletedAt: null } },
      include: { user: { select: { name: true } } },
    }),
    prisma.roomSchedule.findMany({
      where: {
        status: "ACTIVE",
        ...(currentSemester ? { semesterId: currentSemester.id } : {}),
        classroom: { isActive: true, academicYear: { isCurrent: true } },
      },
      include: {
        room: { select: { name: true } },
        classroom: { select: { name: true } },
        subject: { select: { name: true } },
        teacher: { include: { user: { select: { name: true } } } },
      },
      orderBy: [{ dayOfWeek: "asc" }, { startMinutes: "asc" }],
    }),
    prisma.roomScheduleHistory.findMany({
      orderBy: { changedAt: "desc" },
      take: 30,
      include: { changedBy: { select: { name: true } } },
    }),
    prisma.teacherAssignment.findMany({
      where: {
        isActive: true,
        academicYear: { isCurrent: true },
        classroom: { isActive: true, academicYear: { isCurrent: true } },
        subject: { isActive: true },
      },
      select: { classroomId: true, subjectId: true, teacherId: true },
    }),
  ]);

  const scheduleRows: ScheduleBoardItem[] = schedules.map((s) => ({
    id: s.id,
    roomId: s.roomId,
    roomName: s.room.name,
    classroomId: s.classroomId,
    classroomName: s.classroom.name,
    subjectId: s.subjectId,
    subjectName: s.subject?.name ?? null,
    teacherId: s.teacherId,
    teacherName: s.teacher?.user.name ?? null,
    semesterId: s.semesterId,
    title: s.title,
    scheduleDate: s.scheduleDate.toISOString(),
    dayOfWeek: s.dayOfWeek,
    startTime: s.startTime,
    endTime: s.endTime,
    startMinutes: s.startMinutes,
    endMinutes: s.endMinutes,
    isRecurring: s.isRecurring,
    scheduleType: s.scheduleType,
    status: s.status,
  }));

  const historyRows: ScheduleHistoryLog[] = historyLogs.map((h) => ({
    id: h.id,
    action: h.action,
    details: h.details,
    changedByName: h.changedBy?.name ?? "Sistem / Akun Dihapus",
    changedAt: h.changedAt.toISOString(),
  }));

  return (
    <RoomSchedulingBoard
      semesterId={currentSemester?.id ?? ""}
      rooms={rooms.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        floor: r.floor,
        status: r.status,
        capacity: r.capacity,
      }))}
      classrooms={classrooms}
      subjects={subjects}
      teachers={teachers.map((t) => ({ id: t.id, name: t.user.name }))}
      teachings={teachings}
      schedules={scheduleRows}
      historyLogs={historyRows}
    />
  );
}
