"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import {
  Bell,
  CalendarClock,
  ChevronDown,
  ClipboardList,
  FileWarning,
  Megaphone,
  Star,
  Trash2,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { relativeTimeId } from "@/lib/relative-time";
import {
  deleteAnnouncementCompletelyAction,
  dismissAllFeedItemsAction,
  dismissFeedItemAction,
} from "@/services/notification-actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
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

function FeedRow({
  item,
  onRequestDelete,
  disabled,
}: {
  item: FeedItem;
  onRequestDelete?: (item: FeedItem) => void;
  disabled?: boolean;
}) {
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
            {onRequestDelete ? (
              <button
                type="button"
                disabled={disabled}
                onClick={() => onRequestDelete(item)}
                className="inline-flex items-center gap-1 text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="h-3 w-3" />
                Hapus
              </button>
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
  isAdmin = false,
}: {
  items: FeedItem[];
  title?: string;
  isAdmin?: boolean;
}) {
  const router = useRouter();
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());
  const [active, setActive] = useState<FeedCategory | "ALL">("ALL");
  const [shown, setShown] = useState(PAGE);
  const [pendingDelete, setPendingDelete] = useState<FeedItem | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [isPending, startTransition] = useTransition();

  const list = useMemo(
    () => items.filter((i) => !hiddenIds.has(i.id)),
    [items, hiddenIds]
  );

  const counts = useMemo(() => {
    const m = new Map<FeedCategory, number>();
    for (const i of list) m.set(i.category, (m.get(i.category) ?? 0) + 1);
    return m;
  }, [list]);
  const newCount = list.filter((i) => i.isNew).length;
  const visible = list.filter((i) => active === "ALL" || i.category === active);

  function handleDismissItem(item: FeedItem) {
    setHiddenIds((prev) => new Set(prev).add(item.id));
    setPendingDelete(null);
    startTransition(async () => {
      const res = await dismissFeedItemAction(item.id);
      if (!res.success) {
        setHiddenIds((prev) => {
          const next = new Set(prev);
          next.delete(item.id);
          return next;
        });
        toast.error(res.error ?? "Gagal menghapus pemberitahuan");
        return;
      }
      toast.success("Pemberitahuan dihapus dari dashboard");
      router.refresh();
    });
  }

  function handleDeleteAnnouncementForever(item: FeedItem) {
    if (!item.id.startsWith("a-")) return;
    setHiddenIds((prev) => new Set(prev).add(item.id));
    setPendingDelete(null);
    startTransition(async () => {
      const res = await deleteAnnouncementCompletelyAction(item.id.slice(2));
      if (!res.success) {
        setHiddenIds((prev) => {
          const next = new Set(prev);
          next.delete(item.id);
          return next;
        });
        toast.error(res.error ?? "Gagal menghapus pengumuman");
        return;
      }
      toast.success("Pengumuman dihapus permanen");
      router.refresh();
    });
  }

  function handleClearAll() {
    const targetIds = visible.map((i) => i.id);
    if (targetIds.length === 0) return;
    setHiddenIds((prev) => {
      const next = new Set(prev);
      for (const id of targetIds) next.add(id);
      return next;
    });
    setConfirmClearAll(false);
    startTransition(async () => {
      const res = await dismissAllFeedItemsAction(targetIds);
      if (!res.success) {
        setHiddenIds((prev) => {
          const next = new Set(prev);
          for (const id of targetIds) next.delete(id);
          return next;
        });
        toast.error(res.error ?? "Gagal membersihkan pemberitahuan");
        return;
      }
      toast.success(`${targetIds.length} pemberitahuan dibersihkan`);
      router.refresh();
    });
  }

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
        {visible.length > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isPending}
            onClick={() => setConfirmClearAll(true)}
            className="h-8 text-xs text-muted-foreground hover:text-destructive"
          >
            <Trash2 className="mr-1.5 h-3.5 w-3.5" />
            Bersihkan ({visible.length})
          </Button>
        ) : null}
      </div>

      <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1">
        {(["ALL", ...ORDER] as const).map((key) => {
          const count = key === "ALL" ? list.length : (counts.get(key) ?? 0);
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
              <FeedRow
                key={item.id}
                item={item}
                disabled={isPending}
                onRequestDelete={(target) => setPendingDelete(target)}
              />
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

      {isAdmin && pendingDelete?.id.startsWith("a-") ? (
        <Dialog
          open={Boolean(pendingDelete)}
          onOpenChange={(o) => !o && setPendingDelete(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Hapus pengumuman &ldquo;{pendingDelete.title}&rdquo;?</DialogTitle>
              <DialogDescription>
                Pilih apakah pengumuman ini hanya disembunyikan dari dashboard Anda
                atau dihapus permanen untuk seluruh sekolah.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="flex-col gap-2 sm:flex-col">
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => handleDismissItem(pendingDelete)}
              >
                Hapus dari Dashboard Saya Saja
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={isPending}
                onClick={() => handleDeleteAnnouncementForever(pendingDelete)}
              >
                Hapus Pengumuman Permanen (Semua Akun)
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : (
        <ConfirmDialog
          open={Boolean(pendingDelete)}
          onOpenChange={(o) => !o && setPendingDelete(null)}
          title="Apakah kamu yakin ingin menghapus pemberitahuan ini?"
          description="Pemberitahuan akan dihapus dari daftar Pembaruan Anda."
          confirmLabel="Ya, Hapus"
          loading={isPending}
          onConfirm={() => {
            if (pendingDelete) handleDismissItem(pendingDelete);
          }}
        />
      )}

      <ConfirmDialog
        open={confirmClearAll}
        onOpenChange={setConfirmClearAll}
        title={`Apakah kamu yakin ingin membersihkan ${visible.length} pemberitahuan?`}
        description="Seluruh notifikasi/pemberitahuan di tampilan ini akan dibersihkan dari dashboard Anda."
        confirmLabel="Ya, Bersihkan"
        loading={isPending}
        onConfirm={handleClearAll}
      />
    </section>
  );
}
