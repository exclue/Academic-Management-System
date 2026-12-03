"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { Bell, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  deleteAllNotificationsAction,
  deleteNotificationAction,
  deleteNotificationsAction,
} from "@/services/notification-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  createdAt: string;
}

export function NotificationList({
  items,
  emptyDescription,
}: {
  items: NotificationItem[];
  emptyDescription: string;
}) {
  const [list, setList] = useState(items);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [confirmAll, setConfirmAll] = useState(false);
  const [isPending, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter((n) =>
      `${n.title} ${n.message} ${n.type}`.toLowerCase().includes(q)
    );
  }, [list, search]);

  function toggle(id: string) {
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }

  function removeOne(id: string) {
    const snapshot = list;
    setList((l) => l.filter((n) => n.id !== id));
    setSelected((s) => s.filter((x) => x !== id));
    startTransition(async () => {
      const res = await deleteNotificationAction(id);
      if (!res.success) {
        setList(snapshot);
        toast.error(res.error ?? "Gagal menghapus notifikasi");
      }
    });
  }

  function removeSelected() {
    const ids = selected;
    const snapshot = list;
    setList((l) => l.filter((n) => !ids.includes(n.id)));
    setSelected([]);
    startTransition(async () => {
      const res = await deleteNotificationsAction(ids);
      if (!res.success) {
        setList(snapshot);
        toast.error(res.error ?? "Gagal menghapus notifikasi");
        return;
      }
      toast.success(`${res.count ?? ids.length} notifikasi dihapus`);
    });
  }

  function removeAll() {
    const snapshot = list;
    setList([]);
    setSelected([]);
    startTransition(async () => {
      const res = await deleteAllNotificationsAction();
      if (!res.success) {
        setList(snapshot);
        toast.error(res.error ?? "Gagal menghapus notifikasi");
        return;
      }
      toast.success("Semua notifikasi dihapus");
    });
  }

  if (list.length === 0) {
    return (
      <EmptyState
        icon={Bell}
        title="Belum ada notifikasi"
        description={emptyDescription}
      />
    );
  }

  const allVisibleSelected =
    filtered.length > 0 && filtered.every((n) => selected.includes(n.id));

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari notifikasi..."
            className="bg-card pl-9"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
            <Checkbox
              checked={allVisibleSelected}
              onCheckedChange={() =>
                setSelected(allVisibleSelected ? [] : filtered.map((n) => n.id))
              }
            />
            Pilih semua
          </label>
          {selected.length > 0 ? (
            <Button
              size="sm"
              variant="destructive"
              disabled={isPending}
              onClick={removeSelected}
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
              Hapus terpilih ({selected.length})
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="outline"
            disabled={isPending}
            onClick={() => setConfirmAll(true)}
          >
            Hapus semua
          </Button>
        </div>
      </div>

      <div className="divide-y divide-border rounded-xl border border-border bg-card">
        {filtered.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            Tidak ada notifikasi yang cocok.
          </p>
        ) : (
          filtered.map((n) => (
            <div key={n.id} className="flex items-start gap-3 p-4">
              <Checkbox
                className="mt-1"
                checked={selected.includes(n.id)}
                onCheckedChange={() => toggle(n.id)}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{n.type}</Badge>
                  <span className="text-sm font-medium">{n.title}</span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{n.message}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {format(new Date(n.createdAt), "dd MMM yyyy, HH:mm")}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {n.link ? (
                  <Button asChild size="sm" variant="outline">
                    <Link href={n.link}>Buka</Link>
                  </Button>
                ) : null}
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 text-muted-foreground hover:text-destructive"
                  title="Hapus notifikasi"
                  onClick={() => removeOne(n.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      <ConfirmDialog
        open={confirmAll}
        onOpenChange={setConfirmAll}
        title="Hapus semua notifikasi?"
        description="Seluruh notifikasi Anda akan dihapus permanen."
        confirmLabel="Ya, Hapus Semua"
        onConfirm={() => {
          setConfirmAll(false);
          removeAll();
        }}
      />
    </div>
  );
}
