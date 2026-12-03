"use client";

import { useMemo, useState } from "react";
import { DoorOpen, Search, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";

export interface StudentScheduleItem {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  startMinutes: number;
  endMinutes: number;
  roomName: string;
  floor: string;
  classroomId: string;
  classroomName: string;
  subjectName: string | null;
  title: string | null;
  scheduleType: "CLASS" | "EXAM" | "ACTIVITY";
  teacherName: string | null;
}

const DAYS = [
  { v: 1, l: "Senin" },
  { v: 2, l: "Selasa" },
  { v: 3, l: "Rabu" },
  { v: 4, l: "Kamis" },
  { v: 5, l: "Jumat" },
  { v: 6, l: "Sabtu" },
];

const TYPE_LABEL = { CLASS: "Pelajaran", EXAM: "Ujian", ACTIVITY: "Kegiatan" };

function todayIndex() {
  const d = new Date().getDay(); // 0 = Minggu
  return d === 0 ? 1 : d; // Minggu -> tampilkan Senin
}

function ScheduleCard({
  item,
  mine,
  showClass,
}: {
  item: StudentScheduleItem;
  mine: boolean;
  showClass: boolean;
}) {
  return (
    <li
      className={cn(
        "rounded-xl border p-3.5",
        mine ? "border-primary/60 bg-primary/5" : "border-border bg-card"
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {showClass ? (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-semibold",
                  mine
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-foreground"
                )}
              >
                {item.classroomName}
                {mine ? " · kelas saya" : ""}
              </span>
            ) : null}
            <span className="text-xs text-muted-foreground">
              {TYPE_LABEL[item.scheduleType]}
            </span>
          </div>
          <p className="mt-1.5 font-semibold leading-snug">
            {item.subjectName ?? item.title ?? "Kegiatan Kelas"}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <DoorOpen className="h-3.5 w-3.5" />
              {item.roomName}
            </span>
            {item.teacherName ? <span>{item.teacherName}</span> : null}
          </p>
        </div>
        <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-primary">
          {item.startTime}
          <br className="sm:hidden" />
          <span className="hidden sm:inline"> – </span>
          {item.endTime}
        </span>
      </div>
    </li>
  );
}

export function StudentScheduleView({
  items,
  myClassroomId,
  myClassroomName,
}: {
  items: StudentScheduleItem[];
  myClassroomId: string | null;
  myClassroomName: string | null;
}) {
  const [tab, setTab] = useState<"mine" | "rooms">("mine");
  const [day, setDay] = useState<number>(todayIndex());
  const [q, setQ] = useState("");

  const mine = useMemo(
    () => items.filter((i) => i.classroomId === myClassroomId),
    [items, myClassroomId]
  );

  const dayItems = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items
      .filter((i) => i.dayOfWeek === day)
      .filter(
        (i) =>
          !needle ||
          i.classroomName.toLowerCase().includes(needle) ||
          i.roomName.toLowerCase().includes(needle) ||
          (i.subjectName ?? "").toLowerCase().includes(needle)
      )
      .sort(
        (a, b) =>
          a.startMinutes - b.startMinutes ||
          a.roomName.localeCompare(b.roomName, "id")
      );
  }, [items, day, q]);

  // kelompokkan per jam mulai
  const byTime = useMemo(() => {
    const m = new Map<string, StudentScheduleItem[]>();
    for (const i of dayItems) {
      const key = `${i.startTime} – ${i.endTime}`;
      m.set(key, [...(m.get(key) ?? []), i]);
    }
    return [...m.entries()];
  }, [dayItems]);

  const dayChips = (
    <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      {DAYS.map((d) => (
        <button
          key={d.v}
          type="button"
          onClick={() => setDay(d.v)}
          className={cn(
            "h-10 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors",
            day === d.v
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-background hover:bg-muted"
          )}
        >
          {d.l}
        </button>
      ))}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
        {(
          [
            { k: "mine", l: "Kelas saya", icon: Users },
            { k: "rooms", l: "Semua ruangan", icon: DoorOpen },
          ] as const
        ).map(({ k, l, icon: Icon }) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={cn(
              "flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors",
              tab === k
                ? "bg-background shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="h-4 w-4" />
            {l}
          </button>
        ))}
      </div>

      {tab === "mine" ? (
        <div className="space-y-4">
          {dayChips}
          {(() => {
            const list = mine
              .filter((i) => i.dayOfWeek === day)
              .sort((a, b) => a.startMinutes - b.startMinutes);
            return list.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                Tidak ada jadwal {myClassroomName ?? "kelas"} di hari ini.
              </p>
            ) : (
              <ul className="grid gap-3 md:grid-cols-2">
                {list.map((i) => (
                  <ScheduleCard key={i.id} item={i} mine showClass={false} />
                ))}
              </ul>
            );
          })()}
        </div>
      ) : (
        <div className="space-y-4">
          {dayChips}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="h-11 pl-9 text-base sm:text-sm"
              placeholder="Cari kelas, ruangan, atau mapel"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          {byTime.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              Tidak ada jadwal ruangan di hari ini.
            </p>
          ) : (
            byTime.map(([time, list]) => (
              <section key={time} className="space-y-2">
                <h3 className="font-mono text-sm font-semibold text-muted-foreground">
                  {time}
                </h3>
                <ul className="grid gap-3 md:grid-cols-2">
                  {list.map((i) => (
                    <ScheduleCard
                      key={i.id}
                      item={i}
                      mine={i.classroomId === myClassroomId}
                      showClass
                    />
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
      )}
    </div>
  );
}
