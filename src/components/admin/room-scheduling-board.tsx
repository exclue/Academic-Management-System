"use client";

import { useMemo, useState, useTransition } from "react";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { format } from "date-fns";
import {
  AlertTriangle,
  Building2,
  CalendarDays,
  GripVertical,
  History,
  ListPlus,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  bulkSaveRoomSchedulesAction,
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
  /** Penugasan guru per kelas + mapel (dipakai untuk mengisi guru otomatis) */
  teachings: { classroomId: string; subjectId: string; teacherId: string }[];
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
  armed,
  onToggleArm,
}: {
  classroom: { id: string; name: string };
  armed: boolean;
  onToggleArm: () => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `classroom:${classroom.id}`,
    data: { kind: "classroom", classroom },
  });

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onClick={onToggleArm}
      style={{ touchAction: "none" }}
      className={`flex select-none items-center gap-2 rounded-lg border bg-card px-3 py-2 text-xs font-medium cursor-grab active:cursor-grabbing transition-shadow ${
        armed
          ? "border-primary bg-accent ring-2 ring-primary/40"
          : "border-border"
      } ${isDragging ? "opacity-40" : "hover:border-primary/50"}`}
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
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `schedule:${item.id}`,
    data: { kind: "schedule", item },
  });

  return (
    <div
      ref={setNodeRef}
      className={`rounded-lg border border-primary/30 bg-accent p-2 text-xs transition-shadow ${
        isDragging ? "opacity-40" : ""
      }`}
    >
      <div className="flex items-center justify-between gap-1">
        <button
          type="button"
          {...listeners}
          {...attributes}
          style={{ touchAction: "none" }}
          className="-m-1 cursor-grab p-1 text-muted-foreground hover:text-foreground active:cursor-grabbing"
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
  armed,
  children,
  onQuickAdd,
}: {
  roomId: string;
  slotId: string;
  disabled: boolean;
  armed: boolean;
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
          {armed ? "Taruh di sini" : "Slot Kosong"}
        </button>
      ) : null}
    </div>
  );
}


function BulkScheduleDialog({
  open,
  onOpenChange,
  semesterId,
  rooms,
  classrooms,
  subjects,
  teachings,
  schedules,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  semesterId: string;
  rooms: ScheduleBoardRoom[];
  classrooms: { id: string; name: string }[];
  subjects: { id: string; name: string }[];
  teachings: { classroomId: string; subjectId: string; teacherId: string }[];
  schedules: ScheduleBoardItem[];
}) {
  const [isPending, startTransition] = useTransition();
  const [classroomId, setClassroomId] = useState(classrooms[0]?.id ?? "");
  const [roomId, setRoomId] = useState(rooms[0]?.id ?? "");
  const [grid, setGrid] = useState<Record<string, string>>({});
  const [skipped, setSkipped] = useState<string[]>([]);

  const { assignedSubjects, otherSubjects } = useMemo(() => {
    const ids = new Set(
      teachings.filter((t) => t.classroomId === classroomId).map((t) => t.subjectId)
    );
    return {
      assignedSubjects: subjects.filter((x) => ids.has(x.id)),
      otherSubjects: subjects.filter((x) => !ids.has(x.id)),
    };
  }, [teachings, subjects, classroomId]);

  // Jadwal aktif kelas ini (sudah terisi, tidak bisa ditimpa dari sini)
  const existing = useMemo(() => {
    const map = new Map<string, ScheduleBoardItem>();
    for (const sc of schedules) {
      if (sc.status !== "ACTIVE" || sc.classroomId !== classroomId) continue;
      for (const slot of TIME_SLOTS) {
        if (sc.startMinutes < slot.endMin && sc.endMinutes > slot.startMin) {
          map.set(`${sc.dayOfWeek}|${slot.id}`, sc);
        }
      }
    }
    return map;
  }, [schedules, classroomId]);

  const filled = Object.entries(grid).filter(([k, v]) => v && !existing.has(k));

  function setCell(key: string, value: string) {
    setGrid((g) => ({ ...g, [key]: value }));
  }

  function copyMondayToWeekdays() {
    setGrid((g) => {
      const next = { ...g };
      for (const slot of TIME_SLOTS) {
        const v = g[`1|${slot.id}`];
        if (!v) continue;
        for (let d = 2; d <= 5; d++) {
          if (!existing.has(`${d}|${slot.id}`)) next[`${d}|${slot.id}`] = v;
        }
      }
      return next;
    });
  }

  function handleSubmit() {
    const items = filled.map(([key, subjectId]) => {
      const [day, slotId] = key.split("|");
      const slot = TIME_SLOTS.find((t) => t.id === slotId)!;
      return {
        dayOfWeek: Number(day),
        startTime: slot.start,
        endTime: slot.end,
        subjectId: String(subjectId),
      };
    });
    setSkipped([]);
    startTransition(async () => {
      const res = await bulkSaveRoomSchedulesAction({
        semesterId,
        classroomId,
        roomId,
        items,
      });
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Gagal menyimpan jadwal massal");
        return;
      }
      toast.success(`${res.data.created} jadwal berhasil disimpan`);
      if (res.data.skipped.length > 0) {
        setSkipped(res.data.skipped);
        toast.warning(`${res.data.skipped.length} slot dilewati karena bentrok`);
        return;
      }
      setGrid({});
      onOpenChange(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Isi Jadwal Mapel Massal</DialogTitle>
          <DialogDescription>
            Pilih kelas dan ruangan, lalu pilih mapel untuk setiap hari dan jam.
            Guru terisi otomatis dari penugasan guru. Semua disimpan sekali
            klik.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <Label>Kelas</Label>
            <Select
              value={classroomId}
              onValueChange={(v) => {
                setClassroomId(v);
                setGrid({});
                setSkipped([]);
              }}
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
          <div className="space-y-1">
            <Label>Ruangan</Label>
            <Select value={roomId} onValueChange={setRoomId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {rooms
                  .filter((r) => r.status === "AVAILABLE")
                  .map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={copyMondayToWeekdays}>
              Salin Senin ke Selasa–Jumat
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setGrid({})}>
              Kosongkan
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[720px] text-xs">
            <thead>
              <tr className="bg-secondary/50">
                <th className="p-2 text-left font-semibold">Jam</th>
                {DAYS.map((d) => (
                  <th key={d.value} className="p-2 text-left font-semibold">
                    {d.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TIME_SLOTS.map((slot) => (
                <tr key={slot.id} className="border-t border-border">
                  <td className="whitespace-nowrap p-2 font-mono text-muted-foreground">
                    {slot.start}–{slot.end}
                  </td>
                  {DAYS.map((d) => {
                    const key = `${d.value}|${slot.id}`;
                    const taken = existing.get(key);
                    return (
                      <td key={key} className="p-1">
                        {taken ? (
                          <div className="rounded-md bg-secondary/60 px-2 py-1.5 text-[11px] text-muted-foreground">
                            {taken.subjectName ?? taken.title ?? "Terjadwal"}
                            <span className="block">{taken.roomName}</span>
                          </div>
                        ) : (
                          <select
                            value={grid[key] ?? ""}
                            onChange={(e) => setCell(key, e.target.value)}
                            className="h-9 w-full rounded-md border border-input bg-background px-1.5 text-xs"
                          >
                            <option value="">—</option>
                            {assignedSubjects.length > 0 ? (
                              <>
                                <optgroup label="Ditugaskan di kelas ini">
                                  {assignedSubjects.map((sub) => (
                                    <option key={sub.id} value={sub.id}>
                                      {sub.name}
                                    </option>
                                  ))}
                                </optgroup>
                                {otherSubjects.length > 0 ? (
                                  <optgroup label="Mata pelajaran lainnya">
                                    {otherSubjects.map((sub) => (
                                      <option key={sub.id} value={sub.id}>
                                        {sub.name}
                                      </option>
                                    ))}
                                  </optgroup>
                                ) : null}
                              </>
                            ) : (
                              otherSubjects.map((sub) => (
                                <option key={sub.id} value={sub.id}>
                                  {sub.name}
                                </option>
                              ))
                            )}
                          </select>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {skipped.length > 0 ? (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
            <p className="mb-1 font-semibold">Slot yang dilewati:</p>
            <ul className="list-inside list-disc space-y-0.5">
              {skipped.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Tutup
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={isPending || filled.length === 0 || !roomId}
          >
            {isPending ? "Menyimpan..." : `Simpan ${filled.length} Jadwal`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function RoomSchedulingBoard({
  semesterId,
  rooms,
  classrooms,
  subjects,
  teachers,
  teachings,
  schedules,
  historyLogs,
}: RoomSchedulingBoardProps) {
  const [isPending, startTransition] = useTransition();
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [armedClassroom, setArmedClassroom] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [dragLabel, setDragLabel] = useState<string | null>(null);
  const [weeklySearch, setWeeklySearch] = useState("");
  const [bulkOpen, setBulkOpen] = useState(false);

  // Mouse: geser 6px baru mulai drag. Touch: tahan 180ms baru drag, supaya
  // scroll layar di HP tidak terganggu dan item tidak "terlepas sendiri".
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 8 },
    })
  );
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

  // Selalu tampilkan SEMUA mapel aktif; mapel yang sudah punya penugasan guru di kelas terpilih ditaruh paling atas
  const classSubjects = useMemo(() => {
    const ids = new Set(
      teachings
        .filter((t) => t.classroomId === form.classroomId)
        .map((t) => t.subjectId)
    );
    const assigned = subjects.filter((x) => ids.has(x.id));
    const others = subjects.filter((x) => !ids.has(x.id));
    return {
      assigned,
      others,
      hasAssignments: assigned.length > 0,
    };
  }, [teachings, subjects, form.classroomId]);

  const teachersForPick = useMemo(() => {
    const assignedIds = new Set(
      teachings
        .filter(
          (t) =>
            t.classroomId === form.classroomId && t.subjectId === form.subjectId
        )
        .map((t) => t.teacherId)
    );
    const assigned = teachers.filter((t) => assignedIds.has(t.id));
    const others = teachers.filter((t) => !assignedIds.has(t.id));
    return { assigned, others };
  }, [teachings, teachers, form.classroomId, form.subjectId]);

  /** Pilih mapel: guru langsung terisi dari penugasan kelas + mapel itu. */
  function pickSubject(subjectId: string) {
    const match = teachings.find(
      (t) => t.classroomId === form.classroomId && t.subjectId === subjectId
    );
    setForm((f) => ({
      ...f,
      subjectId,
      teacherId: match ? match.teacherId : subjectId ? f.teacherId : "",
    }));
  }

  /** Pilih kelas: reset mapel/guru bila tidak cocok dengan kelas baru. */
  function pickClassroom(classroomId: string) {
    setForm((f) => {
      const stillValid = teachings.some(
        (t) => t.classroomId === classroomId && t.subjectId === f.subjectId
      );
      const match = teachings.find(
        (t) => t.classroomId === classroomId && t.subjectId === f.subjectId
      );
      return {
        ...f,
        classroomId,
        subjectId: stillValid ? f.subjectId : "",
        teacherId: stillValid && match ? match.teacherId : stillValid ? f.teacherId : "",
      };
    });
  }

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

  function handleDragStart(event: DragStartEvent) {
    const data = event.active.data.current as
      | { kind: "classroom"; classroom: { name: string } }
      | { kind: "schedule"; item: ScheduleBoardItem }
      | undefined;
    setDragLabel(
      data?.kind === "classroom"
        ? data.classroom.name
        : data?.kind === "schedule"
          ? data.item.classroomName
          : null
    );
  }

  function placeClassroom(
    classroom: { id: string; name: string },
    roomId: string,
    slot: (typeof TIME_SLOTS)[number]
  ) {
    setConflictBanner(null);
    startTransition(async () => {
      const res = await saveRoomScheduleAction({
        roomId,
        classroomId: classroom.id,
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
        `${classroom.name} dijadwalkan di slot ${slot.start}–${slot.end}`
      );
    });
  }

  function handleQuickAdd(roomId: string, slot: (typeof TIME_SLOTS)[number]) {
    if (armedClassroom) {
      placeClassroom(armedClassroom, roomId, slot);
      return;
    }
    openNewModal(roomId, slot.start, slot.end);
  }

  function handleDragEnd(event: DragEndEvent) {
    setDragLabel(null);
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
      placeClassroom(activeData.classroom, targetRoomId, slot);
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
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setBulkOpen(true)}>
            <ListPlus className="mr-1.5 h-4 w-4" />
            Isi Jadwal Mapel Massal
          </Button>
          <Button
            onClick={() =>
              openNewModal(rooms[0]?.id ?? "", "07:00", "08:30")
            }
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Buat Jadwal Manual
          </Button>
        </div>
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
        <TabsList className="h-auto w-full justify-start overflow-x-auto">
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

          <DndContext
            sensors={sensors}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragCancel={() => setDragLabel(null)}
          >
            <div className="grid gap-4 lg:grid-cols-5 items-start">
              {/* Classroom Palette — sticky when scrolling rooms */}
              <div className="rounded-xl border border-border bg-card p-3 space-y-2.5 lg:col-span-1 lg:sticky lg:top-20 lg:self-start">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Seret Kelas ke Ruangan
                </p>
                <p className="text-[11px] leading-snug text-muted-foreground">
                  Di HP: tahan sebentar lalu geser, atau ketuk kelas lalu ketuk
                  slot kosong.
                  {armedClassroom ? (
                    <span className="mt-1 block font-semibold text-primary">
                      Terpilih: {armedClassroom.name}
                    </span>
                  ) : null}
                </p>
                <div className="grid grid-cols-2 lg:grid-cols-1 gap-2 max-h-[40vh] overflow-y-auto pr-1 lg:max-h-[calc(100vh-11rem)]">
                  {classrooms.map((cls) => (
                    <DraggableClassroom
                      key={cls.id}
                      classroom={cls}
                      armed={armedClassroom?.id === cls.id}
                      onToggleArm={() =>
                        setArmedClassroom((cur) =>
                          cur?.id === cls.id ? null : cls
                        )
                      }
                    />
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
                              armed={Boolean(armedClassroom)}
                              onQuickAdd={() => handleQuickAdd(room.id, slot)}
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
            <DragOverlay dropAnimation={null}>
              {dragLabel ? (
                <div className="flex items-center gap-2 rounded-lg border border-primary bg-card px-3 py-2 text-xs font-semibold shadow-lg ring-2 ring-primary/40">
                  <GripVertical className="h-3.5 w-3.5 text-primary" />
                  {dragLabel}
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        </TabsContent>

        {/* Weekly View — matriks ringkas: tinggi tetap, tidak memanjang ke bawah */}
        <TabsContent value="weekly" className="mt-4 space-y-3">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={weeklySearch}
              onChange={(e) => setWeeklySearch(e.target.value)}
              placeholder="Cari kelas, ruangan, atau mapel..."
              className="bg-card pl-9"
            />
          </div>
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <div className="min-w-[760px]">
              <div className="grid grid-cols-[96px_repeat(6,minmax(0,1fr))] border-b border-border bg-secondary/40 text-xs font-semibold">
                <div className="p-2 text-muted-foreground">Jam</div>
                {DAYS.map((day) => {
                  const count = activeSchedules.filter(
                    (s) => s.dayOfWeek === day.value
                  ).length;
                  return (
                    <div key={day.value} className="p-2">
                      {day.label}
                      <span className="ml-1 font-normal text-muted-foreground">
                        ({count})
                      </span>
                    </div>
                  );
                })}
              </div>
              {TIME_SLOTS.map((slot) => (
                <div
                  key={slot.id}
                  className="grid grid-cols-[96px_repeat(6,minmax(0,1fr))] border-b border-border last:border-b-0"
                >
                  <div className="p-2 font-mono text-[11px] text-muted-foreground">
                    {slot.start}
                    <br />
                    {slot.end}
                  </div>
                  {DAYS.map((day) => {
                    const q = weeklySearch.trim().toLowerCase();
                    const items = activeSchedules
                      .filter(
                        (s) =>
                          s.dayOfWeek === day.value &&
                          s.startMinutes < slot.endMin &&
                          s.endMinutes > slot.startMin &&
                          (!q ||
                            `${s.classroomName} ${s.roomName} ${s.subjectName ?? ""}`
                              .toLowerCase()
                              .includes(q))
                      )
                      .sort((a, b) =>
                        a.classroomName.localeCompare(b.classroomName)
                      );
                    return (
                      <div
                        key={day.value}
                        className="max-h-36 space-y-1 overflow-y-auto border-l border-border p-1.5"
                      >
                        {items.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => openEditModal(item)}
                            title={`${item.classroomName} · ${item.roomName}${item.subjectName ? ` · ${item.subjectName}` : ""}`}
                            className="block w-full rounded-md border border-border bg-secondary/40 px-1.5 py-1 text-left text-[11px] leading-tight transition-colors hover:bg-secondary"
                          >
                            <span className="font-semibold">
                              {item.classroomName}
                            </span>
                            <span className="block truncate text-muted-foreground">
                              {item.roomName}
                              {item.subjectName ? ` · ${item.subjectName}` : ""}
                            </span>
                          </button>
                        ))}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Klik jadwal untuk mengubah atau membatalkannya. Untuk menambah
            jadwal, gunakan Papan Harian atau “Isi Jadwal Mapel Massal”.
          </p>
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
        <DialogContent className="max-h-[92dvh] w-[calc(100%-1rem)] max-w-[calc(100%-1rem)] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Ubah Jadwal Ruangan" : "Tambah Jadwal Ruangan"}
            </DialogTitle>
            <DialogDescription>
              Konflik ruangan dan konflik kelas dicegah secara otomatis.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveForm} className="space-y-5">
            {/* 1. Kelas & mapel: guru terisi otomatis */}
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-sm">Kelas</Label>
                  <Select
                    value={form.classroomId}
                    onValueChange={(v) => pickClassroom(v)}
                  >
                    <SelectTrigger className="h-11 w-full">
                      <SelectValue>
                        {(v: string | null) =>
                          classrooms.find((c) => c.id === v)?.name ?? "Pilih kelas"
                        }
                      </SelectValue>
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
                <div className="space-y-1.5">
                  <Label className="text-sm">Ruangan</Label>
                  <Select
                    value={form.roomId}
                    onValueChange={(v) => setForm({ ...form, roomId: v })}
                  >
                    <SelectTrigger className="h-11 w-full">
                      <SelectValue>
                        {(v: string | null) =>
                          rooms.find((r) => r.id === v)?.name ?? "Pilih ruangan"
                        }
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {rooms.map((r) => (
                        <SelectItem key={r.id} value={r.id}>
                          {r.name}
                          {r.status !== "AVAILABLE" ? ` (${r.status})` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-sm">Mata pelajaran</Label>
                  <Select
                    value={form.subjectId || "NONE"}
                    onValueChange={(v) => pickSubject(v === "NONE" ? "" : v)}
                  >
                    <SelectTrigger className="h-11 w-full">
                      <SelectValue>
                        {(v: string | null) =>
                          v === "NONE" || !v
                            ? "Umum / Kegiatan"
                            : (subjects.find((x) => x.id === v)?.name ?? "Pilih mapel")
                        }
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">Umum / Kegiatan</SelectItem>
                      {classSubjects.assigned.map((x) => (
                        <SelectItem key={x.id} value={x.id}>
                          {x.name} · ditugaskan
                        </SelectItem>
                      ))}
                      {classSubjects.others.map((x) => (
                        <SelectItem key={x.id} value={x.id}>
                          {x.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {!classSubjects.hasAssignments ? (
                    <p className="text-xs text-amber-600">
                      Kelas ini belum punya penugasan guru. Pilih guru secara
                      manual atau atur di halaman kelas.
                    </p>
                  ) : null}
                </div>
                <div className="space-y-1.5">
                  <Label className="text-sm">Guru pengajar</Label>
                  <Select
                    value={form.teacherId || "NONE"}
                    onValueChange={(v) =>
                      setForm({ ...form, teacherId: v === "NONE" ? "" : v })
                    }
                  >
                    <SelectTrigger className="h-11 w-full">
                      <SelectValue>
                        {(v: string | null) =>
                          v === "NONE" || !v
                            ? "Belum dipilih"
                            : (teachers.find((t) => t.id === v)?.name ?? "Pilih guru")
                        }
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">Belum dipilih</SelectItem>
                      {teachersForPick.assigned.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.name} · ditugaskan
                        </SelectItem>
                      ))}
                      {teachersForPick.others.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {form.teacherId &&
                  teachersForPick.assigned.some((t) => t.id === form.teacherId) ? (
                    <p className="text-xs text-emerald-600">
                      Terisi otomatis dari penugasan kelas.
                    </p>
                  ) : null}
                </div>
              </div>
            </div>

            {/* 2. Waktu: pilih jam pelajaran sekali klik */}
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label className="text-sm">Hari</Label>
                <div className="flex flex-wrap gap-2">
                  {DAYS.map((d) => (
                    <button
                      key={d.value}
                      type="button"
                      onClick={() => setForm({ ...form, dayOfWeek: d.value })}
                      className={`h-10 min-w-[4.25rem] flex-1 rounded-lg border px-3 text-sm font-medium transition-colors sm:flex-none ${
                        form.dayOfWeek === d.value
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background hover:bg-muted"
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm">Jam pelajaran</Label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {TIME_SLOTS.map((t) => {
                    const on = form.startTime === t.start && form.endTime === t.end;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() =>
                          setForm({ ...form, startTime: t.start, endTime: t.end })
                        }
                        className={`h-10 rounded-lg border px-2 text-sm font-medium tabular-nums transition-colors ${
                          on
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background hover:bg-muted"
                        }`}
                      >
                        {t.start} – {t.end}
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">
                      Mulai (atur manual)
                    </Label>
                    <Input
                      type="time"
                      className="h-11 text-base"
                      value={form.startTime}
                      onChange={(e) =>
                        setForm({ ...form, startTime: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">
                      Selesai (atur manual)
                    </Label>
                    <Input
                      type="time"
                      className="h-11 text-base"
                      value={form.endTime}
                      onChange={(e) =>
                        setForm({ ...form, endTime: e.target.value })
                      }
                      required
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Lainnya */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-sm">Jenis jadwal</Label>
                <Select
                  value={form.scheduleType}
                  onValueChange={(v) =>
                    setForm({
                      ...form,
                      scheduleType: v as "CLASS" | "EXAM" | "ACTIVITY",
                    })
                  }
                >
                  <SelectTrigger className="h-11 w-full">
                    <SelectValue>
                      {(v: string | null) =>
                        v === "EXAM"
                          ? "Ujian"
                          : v === "ACTIVITY"
                            ? "Kegiatan Sekolah"
                            : "Pelajaran Rutin"
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CLASS">Pelajaran Rutin</SelectItem>
                    <SelectItem value="EXAM">Ujian</SelectItem>
                    <SelectItem value="ACTIVITY">Kegiatan Sekolah</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex h-11 items-center justify-between self-end rounded-lg border border-border px-3">
                <Label htmlFor="rec-toggle" className="cursor-pointer text-sm">
                  Berulang tiap minggu
                </Label>
                <Switch
                  id="rec-toggle"
                  checked={form.isRecurring}
                  onCheckedChange={(c) => setForm({ ...form, isRecurring: c })}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-sm">Catatan (opsional)</Label>
              <Input
                className="h-11"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Contoh: Praktikum Pemrograman Web"
              />
            </div>

            {conflictBanner ? (
              <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{conflictBanner}</p>
              </div>
            ) : null}

            <DialogFooter className="mx-0 mb-0 flex-col-reverse gap-2 sm:flex-row sm:justify-between">
              {editing ? (
                <Button
                  type="button"
                  variant="destructive"
                  className="h-11 sm:h-9"
                  onClick={() => setConfirmCancelOpen(true)}
                  disabled={isPending}
                >
                  <Trash2 className="mr-1.5 h-4 w-4" />
                  Batalkan Jadwal
                </Button>
              ) : (
                <span className="hidden sm:block" />
              )}
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 sm:h-9"
                  onClick={() => setModalOpen(false)}
                >
                  Tutup
                </Button>
                <Button type="submit" className="h-11 sm:h-9" disabled={isPending}>
                  {isPending ? "Menyimpan..." : "Simpan Jadwal"}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <BulkScheduleDialog
        open={bulkOpen}
        onOpenChange={setBulkOpen}
        semesterId={semesterId}
        rooms={rooms}
        classrooms={classrooms}
        subjects={subjects}
        teachings={teachings}
        schedules={schedules}
      />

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
