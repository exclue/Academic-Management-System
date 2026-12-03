"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  Bell,
  CalendarClock,
  ChevronDown,
  ClipboardList,
  FileWarning,
  Megaphone,
  Star,
  Trophy,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { relativeTimeId } from "@/lib/relative-time";
import type { FeedCategory, FeedItem } from "@/services/updates-feed";

const CATEGORY_META: Record<
  FeedCategory,
  { label: string; icon: typeof Bell; tone: string }
> = {
  ANNOUNCEMENT: {
    label: "Pengumuman",
    icon: Megaphone,
    tone: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  },
  TASK: {
    label: "Tugas",
    icon: ClipboardList,
    tone: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  },
  GRADE: {
    label: "Nilai",
    icon: Star,
    tone: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  },
  REPORT: {
    label: "Laporan",
    icon: FileWarning,
    tone: "bg-rose-500/15 text-rose-700 dark:text-rose-400",
  },
  SCHEDULE: {
    label: "Jadwal",
    icon: CalendarClock,
    tone: "bg-violet-500/15 text-violet-700 dark:text-violet-400",
  },
  OTHER: {
    label: "Lainnya",
    icon: Trophy,
    tone: "bg-muted text-muted-foreground",
  },
};

const ORDER: FeedCategory[] = [
  "ANNOUNCEMENT",
  "TASK",
  "GRADE",
  "REPORT",
  "SCHEDULE",
  "OTHER",
];

const PAGE = 5;

function FeedRow({ item }: { item: FeedItem }) {
  const [open, setOpen] = useState(false);
  const meta = CATEGORY_META[item.category];
  const Icon = meta.icon;
  const created = new Date(item.createdAt);
  const long = item.message.length > 110;

  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex gap-3">
        <span
          className={cn(
            "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
            meta.tone
          )}
        >
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {item.isNew ? (
              <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-primary-foreground">
                New
              </span>
            ) : null}
            {item.priority === "URGENT" ? (
              <span className="rounded-full bg-destructive px-2 py-0.5 text-[11px] font-semibold text-white">
                Mendesak
              </span>
            ) : item.priority === "IMPORTANT" ? (
              <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-white">
                Penting
              </span>
            ) : null}
            <p className="text-sm font-semibold leading-snug">{item.title}</p>
          </div>
          <p
            className={cn(
              "mt-1 text-sm text-muted-foreground whitespace-pre-line",
              !open && "line-clamp-2"
            )}
          >
            {item.message}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span
              className="font-medium text-foreground/80"
              suppressHydrationWarning
            >
              {relativeTimeId(created)}
            </span>
            <span className="text-muted-foreground" suppressHydrationWarning>
              {format(created, "dd MMM yyyy, HH:mm")}
            </span>
            {long ? (
              <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                className="text-primary hover:underline"
              >
                {open ? "Ringkas" : "Selengkapnya"}
              </button>
            ) : null}
            {item.href ? (
              <Link
                href={item.href}
                className="font-medium text-primary hover:underline"
              >
                Buka
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    </li>
  );
}

export function UpdatesFeed({
  items,
  title = "Pembaruan",
}: {
  items: FeedItem[];
  title?: string;
}) {
  const [active, setActive] = useState<FeedCategory | "ALL">("ALL");
  const [shown, setShown] = useState(PAGE);

  const counts = useMemo(() => {
    const m = new Map<FeedCategory, number>();
    for (const i of items) m.set(i.category, (m.get(i.category) ?? 0) + 1);
    return m;
  }, [items]);
  const newCount = items.filter((i) => i.isNew).length;
  const visible = items.filter((i) => active === "ALL" || i.category === active);

  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-primary" />
          <h2 className="text-base font-semibold">{title}</h2>
          {newCount > 0 ? (
            <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">
              {newCount} baru
            </span>
          ) : null}
        </div>
      </div>

      <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1">
        {(["ALL", ...ORDER] as const).map((key) => {
          const count = key === "ALL" ? items.length : (counts.get(key) ?? 0);
          if (key !== "ALL" && count === 0) return null;
          const isActive = active === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setActive(key);
                setShown(PAGE);
              }}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1.5 text-sm transition-colors",
                isActive
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background hover:bg-muted"
              )}
            >
              {key === "ALL" ? "Semua" : CATEGORY_META[key].label}
              <span className="ml-1.5 text-xs opacity-80">{count}</span>
            </button>
          );
        })}
      </div>

      {visible.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Belum ada pembaruan.
        </p>
      ) : (
        <>
          <ul className="mt-4 divide-y divide-border">
            {visible.slice(0, shown).map((item) => (
              <FeedRow key={item.id} item={item} />
            ))}
          </ul>
          {visible.length > shown ? (
            <button
              type="button"
              onClick={() => setShown((n) => n + PAGE)}
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-border py-2 text-sm font-medium hover:bg-muted"
            >
              <ChevronDown className="h-4 w-4" />
              Tampilkan lebih banyak ({visible.length - shown})
            </button>
          ) : null}
        </>
      )}
    </section>
  );
}
