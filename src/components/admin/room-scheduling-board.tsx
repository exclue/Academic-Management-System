"use client";

import { useMemo, useState, useTransition } from "react";
import {
  DndContext,
  useDraggable,
  useDroppable,
  type DragEndEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { format } from "date-fns";
import {
  AlertTriangle,
  Building2,
  CalendarDays,
  GripVertical,
  History,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  cancelRoomScheduleAction,
  saveRoomScheduleAction,
} from "@/services/admin-actions";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { StatusBadge } from "@/components/shared/status-badge";

export interface ScheduleBoardRoom {
  id: string;
  code: string;
  name: string;
  floor: string;
  status: string;
  capacity: number;
}

export interface ScheduleBoardItem {
  id: string;
  roomId: string;
  roomName: string;
  classroomId: string;
  classroomName: string;
  subjectId: string | null;
  subjectName: string | null;
  teacherId: string | null;
  teacherName: string | null;
  semesterId: string;
  title: string | null;
  scheduleDate: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  startMinutes: number;
  endMinutes: number;
  isRecurring: boolean;
  scheduleType: "CLASS" | "EXAM" | "ACTIVITY";
  status: string;
}

export interface ScheduleHistoryLog {
  id: string;
  action: string;
  details: string;
  changedByName: string;
  changedAt: string;
}

interface RoomSchedulingBoardProps {
  semesterId: string;
  rooms: ScheduleBoardRoom[];
  classrooms: { id: string; name: string }[];
  subjects: { id: string; name: string }[];
  teachers: { id: string; name: string }[];
  schedules: ScheduleBoardItem[];
  historyLogs: ScheduleHistoryLog[];
}

const DAYS = [
  { value: 1, label: "Senin" },
  { value: 2, label: "Selasa" },
  { value: 3, label: "Rabu" },
  { value: 4, label: "Kamis" },
  { value: 5, label: "Jumat" },
  { value: 6, label: "Sabtu" },
];

const TIME_SLOTS = [
  { id: "07:00-08:30", start: "07:00", end: "08:30", startMin: 420, endMin: 510 },
  { id: "08:30-10:00", start: "08:30", end: "10:00", startMin: 510, endMin: 600 },
  { id: "10:15-11:45", start: "10:15", end: "11:45", startMin: 615, endMin: 705 },
  { id: "12:30-14:00", start: "12:30", end: "14:00", startMin: 750, endMin: 840 },
  { id: "14:00-15:30", start: "14:00", end: "15:30", startMin: 840, endMin: 930 },
];

function DraggableClassroom({
  classroom,
}: {
  classroom: { id: string; name: string };
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: `classroom:${classroom.id}`,
      data: { kind: "classroom", classroom },
    });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform) }}
      {...listeners}
      {...attributes}
      className={`flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium cursor-grab active:cursor-grabbing transition-shadow ${
        isDragging ? "opacity-60 shadow-md ring-2 ring-primary" : "hover:border-primary/50"
      }`}
    >
      <GripVertical className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
      <span className="truncate">{classroom.name}</span>
    </div>
  );
}

function DraggableScheduleBlock({
  item,
  onClick,
}: {
  item: ScheduleBoardItem;
  onClick: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: `schedule:${item.id}`,
      data: { kind: "schedule", item },
    });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform) }}
      className={`rounded-lg border border-primary/30 bg-accent p-2 text-xs transition-shadow ${
        isDragging ? "opacity-50 ring-2 ring-primary" : ""
      }`}
    >
      <div className="flex items-center justify-between gap-1">
        <button
          type="button"
          {...listeners}
          {...attributes}
          className="cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground"
          title="Seret untuk memindahkan jadwal"
        >
          <GripVertical className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onClick}
          className="flex-1 text-left font-semibold text-foreground truncate hover:underline"
        >
          {item.classroomName}
        </button>
      </div>
      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
        {item.subjectName ?? item.title ?? item.scheduleType}
      </p>
      <p className="mt-0.5 font-mono text-[10px] text-primary">
        {item.startTime}–{item.endTime}
      </p>
    </div>
  );
}

function DroppableCell({
  roomId,
  slotId,
  disabled,
  children,
  onQuickAdd,
}: {
  roomId: string;
  slotId: string;
  disabled: boolean;
  children: React.ReactNode;
  onQuickAdd: () => void;
}) {
  const { isOver, setNodeRef } = useDroppable({
    id: `cell|${roomId}|${slotId}`,
    disabled,
  });

  return (
    <div
      ref={setNodeRef}
      className={`min-h-[76px] rounded-lg border p-1.5 transition-colors ${
        disabled
          ? "border-dashed border-border bg-secondary/40 opacity-60"
          : isOver
            ? "border-primary bg-accent/80 ring-2 ring-primary/30"
            : "border-border bg-background/60 hover:border-border/80"
      }`}
    >
      {children}
      {!disabled && !children ? (
        <button
          type="button"
          onClick={onQuickAdd}
          className="flex h-full min-h-[60px] w-full items-center justify-center rounded text-[11px] text-muted-foreground/70 hover:bg-secondary/70 hover:text-foreground transition-colors"
        >
          <Plus className="mr-1 h-3 w-3" />
          Slot Kosong
        </button>
      ) : null}
    </div>
  );
}

export function RoomSchedulingBoard({
  semesterId,
  rooms,
  classrooms,
  subjects,
  teachers,
  schedules,
  historyLogs,
}: RoomSchedulingBoardProps) {
  const [isPending, startTransition] = useTransition();
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [floorFilter, setFloorFilter] = useState("ALL");
  const [conflictBanner, setConflictBanner] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ScheduleBoardItem | null>(null);

  const [form, setForm] = useState({
    roomId: rooms[0]?.id ?? "",
    classroomId: classrooms[0]?.id ?? "",
    subjectId: "",
    teacherId: "",
    title: "",
    scheduleDate: format(new Date(), "yyyy-MM-dd"),
    dayOfWeek: 1,
    startTime: "07:00",
    endTime: "08:30",
    isRecurring: true,
    scheduleType: "CLASS" as "CLASS" | "EXAM" | "ACTIVITY",
  });

  const activeSchedules = useMemo(
    () => schedules.filter((s) => s.status === "ACTIVE"),
    [schedules]
  );

  const visibleRooms = useMemo(
    () =>
      rooms.filter((r) => floorFilter === "ALL" || r.floor === floorFilter),
    [rooms, floorFilter]
  );

  function openNewModal(roomId: string, startTime: string, endTime: string) {
    setEditing(null);
    setConflictBanner(null);
    setForm({
      roomId,
      classroomId: classrooms[0]?.id ?? "",
      subjectId: "",
      teacherId: "",
      title: "",
      scheduleDate: format(new Date(), "yyyy-MM-dd"),
      dayOfWeek: selectedDay,
      startTime,
      endTime,
      isRecurring: true,
      scheduleType: "CLASS",
    });
    setModalOpen(true);
  }

  function openEditModal(item: ScheduleBoardItem) {
    setEditing(item);
    setConflictBanner(null);
    setForm({
      roomId: item.roomId,
      classroomId: item.classroomId,
      subjectId: item.subjectId ?? "",
      teacherId: item.teacherId ?? "",
      title: item.title ?? "",
      scheduleDate: item.scheduleDate.slice(0, 10),
      dayOfWeek: item.dayOfWeek,
      startTime: item.startTime,
      endTime: item.endTime,
      isRecurring: item.isRecurring,
      scheduleType: item.scheduleType,
    });
    setModalOpen(true);
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;

    const overStr = String(over.id);
    if (!overStr.startsWith("cell|")) return;

    const [, targetRoomId, slotId] = overStr.split("|");
    const slot = TIME_SLOTS.find((t) => t.id === slotId);
    if (!targetRoomId || !slot) return;

    const activeData = active.data.current as
      | { kind: "classroom"; classroom: { id: string; name: string } }
      | { kind: "schedule"; item: ScheduleBoardItem }
      | undefined;

    if (!activeData) return;

    setConflictBanner(null);

    if (activeData.kind === "classroom") {
      startTransition(async () => {
        const res = await saveRoomScheduleAction({
          roomId: targetRoomId,
          classroomId: activeData.classroom.id,
          semesterId,
          scheduleDate: format(new Date(), "yyyy-MM-dd"),
          dayOfWeek: selectedDay,
          startTime: slot.start,
          endTime: slot.end,
          isRecurring: true,
          scheduleType: "CLASS",
        });

        if (!res.success) {
          setConflictBanner(res.error ?? "Konflik penjadwalan");
          toast.error(res.error ?? "Gagal menjadwalkan kelas");
          return;
        }
        toast.success(
          `${activeData.classroom.name} dijadwalkan di slot ${slot.start}–${slot.end}`
        );
      });
    } else if (activeData.kind === "schedule") {
      const existing = activeData.item;
      startTransition(async () => {
        const res = await saveRoomScheduleAction(
          {
            roomId: targetRoomId,
            classroomId: existing.classroomId,
            subjectId: existing.subjectId,
            teacherId: existing.teacherId,
            semesterId: existing.semesterId,
            title: existing.title ?? "",
            scheduleDate: existing.scheduleDate.slice(0, 10),
            dayOfWeek: selectedDay,
            startTime: slot.start,
            endTime: slot.end,
            isRecurring: existing.isRecurring,
            scheduleType: existing.scheduleType,
          },
          existing.id
        );

        if (!res.success) {
          setConflictBanner(res.error ?? "Konflik saat memindahkan jadwal");
          toast.error(res.error ?? "Konflik jadwal");
          return;
        }
        toast.success("Jadwal berhasil dipindahkan");
      });
    }
  }

  function handleSaveForm(e: React.FormEvent) {
    e.preventDefault();
    setConflictBanner(null);
    startTransition(async () => {
      const res = await saveRoomScheduleAction(
        {
          ...form,
          semesterId,
          subjectId: form.subjectId || null,
          teacherId: form.teacherId || null,
        },
        editing?.id
      );

      if (!res.success) {
        setConflictBanner(res.error ?? "Terjadi konflik penjadwalan");
        toast.error(res.error ?? "Gagal menyimpan jadwal");
        return;
      }

      toast.success(editing ? "Jadwal diperbarui" : "Jadwal ruangan disimpan");
      setModalOpen(false);
    });
  }

  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  function handleCancelSchedule() {
    if (!editing) return;
    startTransition(async () => {
      await cancelRoomScheduleAction(editing.id);
      toast.success("Jadwal dibatalkan");
      setConfirmCancelOpen(false);
      setModalOpen(false);
    });
  }

  const availableRoomsToday = useMemo(() => {
    return rooms.filter((r) => r.status === "AVAILABLE");
  }, [rooms]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Penjadwalan Ruangan Interaktif
          </h1>
          <p className="text-sm text-muted-foreground">
            Seret kelas atau jadwal yang ada ke slot ruangan yang tersedia.
            Sistem otomatis memblokir bentrok ruangan maupun kelas.
          </p>
        </div>
        <Button
          onClick={() =>
            openNewModal(rooms[0]?.id ?? "", "07:00", "08:30")
          }
        >
          <Plus className="mr-1.5 h-4 w-4" />
          Buat Jadwal Manual
        </Button>
      </div>

      {conflictBanner ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 text-sm text-destructive">
          <AlertTriangle className="h-4.5 w-4.5 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Konflik Penjadwalan Terdeteksi</p>
            <p className="text-xs">{conflictBanner}</p>
          </div>
        </div>
      ) : null}

      <Tabs defaultValue="daily">
        <TabsList>
          <TabsTrigger value="daily">
            <CalendarDays className="mr-1.5 h-3.5 w-3.5" />
            Papan Harian (Drag &amp; Drop)
          </TabsTrigger>
          <TabsTrigger value="weekly">Ringkasan Mingguan</TabsTrigger>
          <TabsTrigger value="availability">Ketersediaan Ruangan</TabsTrigger>
          <TabsTrigger value="history">
            <History className="mr-1.5 h-3.5 w-3.5" />
            Riwayat Jadwal
          </TabsTrigger>
        </TabsList>

        {/* Interactive Drag-and-Drop Daily Board */}
        <TabsContent value="daily" className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3">
            <div className="flex flex-wrap gap-1.5">
              {DAYS.map((d) => (
                <Button
                  key={d.value}
                  size="sm"
                  variant={selectedDay === d.value ? "default" : "outline"}
                  onClick={() => setSelectedDay(d.value)}
                >
                  {d.label}
                </Button>
              ))}
            </div>
            <Select value={floorFilter} onValueChange={setFloorFilter}>
              <SelectTrigger className="w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Lantai</SelectItem>
                <SelectItem value="FLOOR_1">Lantai 1</SelectItem>
                <SelectItem value="FLOOR_2">Lantai 2</SelectItem>
                <SelectItem value="FLOOR_3">Lantai 3</SelectItem>
                <SelectItem value="OUTDOOR">Area Luar</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <DndContext onDragEnd={handleDragEnd}>
            <div className="grid gap-4 lg:grid-cols-5 items-start">
              {/* Classroom Palette — sticky when scrolling rooms */}
              <div className="rounded-xl border border-border bg-card p-3 space-y-2.5 lg:col-span-1 lg:sticky lg:top-20 lg:self-start">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Seret Kelas ke Ruangan
                </p>
                <div className="grid grid-cols-2 lg:grid-cols-1 gap-2 max-h-[calc(100vh-11rem)] overflow-y-auto pr-1">
                  {classrooms.map((cls) => (
                    <DraggableClassroom key={cls.id} classroom={cls} />
                  ))}
                </div>
              </div>

              {/* Rooms x Time Slots Matrix */}
              <div className="rounded-xl border border-border bg-card p-3 overflow-x-auto lg:col-span-4">
                <div className="min-w-[780px] space-y-2">
                  <div className="grid grid-cols-6 gap-2 border-b border-border pb-2 text-xs font-semibold text-muted-foreground">
                    <div>Ruangan</div>
                    {TIME_SLOTS.map((slot) => (
                      <div key={slot.id} className="text-center font-mono">
                        {slot.start} – {slot.end}
                      </div>
                    ))}
                  </div>

                  {visibleRooms.map((room) => {
                    const roomBlocked =
                      room.status === "MAINTENANCE" ||
                      room.status === "UNAVAILABLE";
                    return (
                      <div
                        key={room.id}
                        className="grid grid-cols-6 gap-2 items-stretch"
                      >
                        <div className="flex flex-col justify-center rounded-lg bg-secondary/50 px-2.5 py-2">
                          <span className="text-xs font-semibold">
                            {room.name}
                          </span>
                          <span className="text-[10px] text-muted-foreground">
                            Kap. {room.capacity} &middot; {room.status}
                          </span>
                        </div>

                        {TIME_SLOTS.map((slot) => {
                          const matched = activeSchedules.find(
                            (s) =>
                              s.roomId === room.id &&
                              s.dayOfWeek === selectedDay &&
                              s.startMinutes < slot.endMin &&
                              s.endMinutes > slot.startMin
                          );

                          return (
                            <DroppableCell
                              key={slot.id}
                              roomId={room.id}
                              slotId={slot.id}
                              disabled={roomBlocked}
                              onQuickAdd={() =>
                                openNewModal(room.id, slot.start, slot.end)
                              }
                            >
                              {matched ? (
                                <DraggableScheduleBlock
                                  item={matched}
                                  onClick={() => openEditModal(matched)}
                                />
                              ) : null}
                            </DroppableCell>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </DndContext>
        </TabsContent>

        {/* Weekly View */}
        <TabsContent value="weekly" className="mt-4">
          <div className="grid gap-4 md:grid-cols-3">
            {DAYS.map((day) => {
              const items = activeSchedules
                .filter((s) => s.dayOfWeek === day.value)
                .sort((a, b) => a.startMinutes - b.startMinutes);

              return (
                <div
                  key={day.value}
                  className="rounded-xl border border-border bg-card p-4 space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-border pb-2">
                    <h3 className="font-semibold">{day.label}</h3>
                    <Badge variant="secondary">{items.length} jadwal</Badge>
                  </div>
                  {items.length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted-foreground">
                      Belum ada jadwal
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {items.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="w-full rounded-lg border border-border bg-secondary/40 p-2.5 text-left hover:bg-secondary transition-colors"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold">
                              {item.classroomName}
                            </span>
                            <span className="font-mono text-primary">
                              {item.startTime}–{item.endTime}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {item.roomName}
                            {item.subjectName ? ` · ${item.subjectName}` : ""}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </TabsContent>

        {/* Room Availability */}
        <TabsContent value="availability" className="mt-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {availableRoomsToday.map((r) => {
              const usedCount = activeSchedules.filter(
                (s) => s.roomId === r.id && s.dayOfWeek === selectedDay
              ).length;
              return (
                <div
                  key={r.id}
                  className="rounded-xl border border-border bg-card p-4 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-semibold text-sm">
                      <Building2 className="h-4 w-4 text-primary" />
                      {r.name}
                    </span>
                    <StatusBadge value={r.status} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Terisi {usedCount} dari {TIME_SLOTS.length} slot pada{" "}
                    {DAYS.find((d) => d.value === selectedDay)?.label}
                  </p>
                </div>
              );
            })}
          </div>
        </TabsContent>

        {/* Schedule History */}
        <TabsContent value="history" className="mt-4">
          <div className="divide-y divide-border rounded-xl border border-border bg-card">
            {historyLogs.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">
                Belum ada riwayat perubahan jadwal.
              </p>
            ) : (
              historyLogs.map((h) => (
                <div
                  key={h.id}
                  className="flex flex-col gap-1 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-medium">{h.details}</p>
                    <p className="text-xs text-muted-foreground">
                      Oleh {h.changedByName} &middot; {h.action}
                    </p>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {format(new Date(h.changedAt), "dd MMM yyyy, HH:mm")}
                  </span>
                </div>
              ))
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* Add / Edit Schedule Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Ubah Jadwal Ruangan" : "Tambah Jadwal Ruangan"}
            </DialogTitle>
            <DialogDescription>
              Konflik ruangan dan konflik kelas dicegah secara otomatis.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveForm} className="space-y-3.5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Ruangan</Label>
                <Select
                  value={form.roomId}
                  onValueChange={(v) => setForm({ ...form, roomId: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {rooms.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.name} ({r.status})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Kelas</Label>
                <Select
                  value={form.classroomId}
                  onValueChange={(v) => setForm({ ...form, classroomId: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {classrooms.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Mata Pelajaran (opsional)</Label>
                <Select
                  value={form.subjectId || "NONE"}
                  onValueChange={(v) =>
                    setForm({ ...form, subjectId: v === "NONE" ? "" : v })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Umum / Kegiatan</SelectItem>
                    {subjects.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Guru Pengajar (opsional)</Label>
                <Select
                  value={form.teacherId || "NONE"}
                  onValueChange={(v) =>
                    setForm({ ...form, teacherId: v === "NONE" ? "" : v })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Belum dipilih</SelectItem>
                    {teachers.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label>Hari</Label>
                <Select
                  value={String(form.dayOfWeek)}
                  onValueChange={(v) =>
                    setForm({ ...form, dayOfWeek: Number(v) })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DAYS.map((d) => (
                      <SelectItem key={d.value} value={String(d.value)}>
                        {d.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Jam Mulai</Label>
                <Input
                  type="time"
                  value={form.startTime}
                  onChange={(e) =>
                    setForm({ ...form, startTime: e.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Jam Selesai</Label>
                <Input
                  type="time"
                  value={form.endTime}
                  onChange={(e) =>
                    setForm({ ...form, endTime: e.target.value })
                  }
                  required
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Jenis Jadwal</Label>
                <Select
                  value={form.scheduleType}
                  onValueChange={(v) =>
                    setForm({
                      ...form,
                      scheduleType: v as "CLASS" | "EXAM" | "ACTIVITY",
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CLASS">Pelajaran Rutin</SelectItem>
                    <SelectItem value="EXAM">Ujian</SelectItem>
                    <SelectItem value="ACTIVITY">Kegiatan Sekolah</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2 mt-5 sm:mt-0">
                <Label htmlFor="rec-toggle" className="cursor-pointer">
                  Berulang Mingguan
                </Label>
                <Switch
                  id="rec-toggle"
                  checked={form.isRecurring}
                  onCheckedChange={(c) => setForm({ ...form, isRecurring: c })}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label>Judul / Catatan (opsional)</Label>
              <Input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Contoh: Praktikum Pemrograman Web"
              />
            </div>

            <DialogFooter className="flex items-center justify-between gap-2">
              {editing ? (
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => setConfirmCancelOpen(true)}
                  disabled={isPending}
                >
                  <Trash2 className="mr-1.5 h-4 w-4" />
                  Batalkan Jadwal
                </Button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalOpen(false)}
                >
                  Tutup
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending ? "Menyimpan..." : "Simpan Jadwal"}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmCancelOpen}
        onOpenChange={setConfirmCancelOpen}
        title="Apakah kamu yakin ingin membatalkan jadwal ruangan ini?"
        description="Slot jadwal ruangan akan dibatalkan dan dicatat di riwayat perubahan jadwal."
        confirmLabel="Ya, Batalkan Jadwal"
        loading={isPending}
        onConfirm={handleCancelSchedule}
      />
    </div>
  );
}
