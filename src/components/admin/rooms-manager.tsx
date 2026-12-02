"use client";

import { useMemo, useState, useTransition } from "react";
import { Building2, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { saveRoomAction } from "@/services/admin-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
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

export interface SchoolRoomItem {
  id: string;
  code: string;
  name: string;
  floor: "FLOOR_1" | "FLOOR_2" | "FLOOR_3" | "OUTDOOR";
  capacity: number;
  roomType: "CLASSROOM" | "LAB" | "HALL" | "MOSQUE_AREA" | "LIBRARY" | "OTHER";
  status: "AVAILABLE" | "OCCUPIED" | "MAINTENANCE" | "UNAVAILABLE";
  description: string | null;
}

const FLOOR_LABELS: Record<SchoolRoomItem["floor"], string> = {
  FLOOR_1: "Lantai 1",
  FLOOR_2: "Lantai 2",
  FLOOR_3: "Lantai 3",
  OUTDOOR: "Area Luar Gedung",
};

export function RoomsManager({ rooms }: { rooms: SchoolRoomItem[] }) {
  const [isPending, startTransition] = useTransition();
  const [floorFilter, setFloorFilter] = useState("ALL");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<SchoolRoomItem | null>(null);

  const [form, setForm] = useState<{
    code: string;
    name: string;
    floor: SchoolRoomItem["floor"];
    capacity: number;
    roomType: SchoolRoomItem["roomType"];
    status: SchoolRoomItem["status"];
    description: string;
  }>({
    code: "",
    name: "",
    floor: "FLOOR_1",
    capacity: 36,
    roomType: "CLASSROOM",
    status: "AVAILABLE",
    description: "",
  });

  function openCreate() {
    setEditing(null);
    setForm({
      code: "",
      name: "",
      floor: "FLOOR_1",
      capacity: 36,
      roomType: "CLASSROOM",
      status: "AVAILABLE",
      description: "",
    });
    setOpen(true);
  }

  function openEdit(r: SchoolRoomItem) {
    setEditing(r);
    setForm({
      code: r.code,
      name: r.name,
      floor: r.floor,
      capacity: r.capacity,
      roomType: r.roomType,
      status: r.status,
      description: r.description ?? "",
    });
    setOpen(true);
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveRoomAction(form, editing?.id);
      if (!res.success) {
        toast.error(res.error ?? "Gagal menyimpan ruangan");
        return;
      }
      toast.success(editing ? "Data ruangan diperbarui" : "Ruangan ditambahkan");
      setOpen(false);
    });
  }

  const filtered = useMemo(() => {
    return rooms.filter(
      (r) => floorFilter === "ALL" || r.floor === floorFilter
    );
  }, [rooms, floorFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Manajemen Ruangan Sekolah
          </h1>
          <p className="text-sm text-muted-foreground">
            Kelola ruangan Lantai 1, Lantai 2, Lantai 3, dan Area Luar Gedung
            beserta kapasitas dan status ketersediaannya.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-1.5 h-4 w-4" />
          Tambah Ruangan
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "ALL", label: `Semua (${rooms.length})` },
            { id: "FLOOR_1", label: "Lantai 1" },
            { id: "FLOOR_2", label: "Lantai 2" },
            { id: "FLOOR_3", label: "Lantai 3" },
            { id: "OUTDOOR", label: "Area Luar Gedung" },
          ] as const
        ).map((tab) => (
          <Button
            key={tab.id}
            size="sm"
            variant={floorFilter === tab.id ? "default" : "outline"}
            onClick={() => setFloorFilter(tab.id)}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {filtered.map((room) => (
          <div
            key={room.id}
            className="flex flex-col justify-between rounded-xl border border-border bg-card p-4"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-primary shrink-0" />
                  <h3 className="font-semibold">{room.name}</h3>
                </div>
                <StatusBadge value={room.status} />
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge variant="secondary">{FLOOR_LABELS[room.floor]}</Badge>
                <Badge variant="outline">{room.roomType}</Badge>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Kode: <span className="font-mono">{room.code}</span> &middot;
                Kapasitas {room.capacity} orang
              </p>
              {room.description ? (
                <p className="mt-1.5 text-xs text-muted-foreground line-clamp-2">
                  {room.description}
                </p>
              ) : null}
            </div>

            <div className="mt-3 flex justify-end border-t border-border pt-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => openEdit(room)}
              >
                <Pencil className="mr-1.5 h-3.5 w-3.5" />
                Ubah
              </Button>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Ubah Data Ruangan" : "Tambah Ruangan Baru"}
            </DialogTitle>
            <DialogDescription>
              Perubahan status atau kapasitas ruangan langsung berlaku pada
              penjadwalan ruangan.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSubmit} className="space-y-3.5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Kode Ruangan</Label>
                <Input
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  placeholder="206A"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Nama Ruangan</Label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Lab 206A"
                  required
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Lantai / Lokasi</Label>
                <Select
                  value={form.floor}
                  onValueChange={(v) =>
                    setForm({ ...form, floor: v as SchoolRoomItem["floor"] })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="FLOOR_1">Lantai 1</SelectItem>
                    <SelectItem value="FLOOR_2">Lantai 2</SelectItem>
                    <SelectItem value="FLOOR_3">Lantai 3</SelectItem>
                    <SelectItem value="OUTDOOR">Area Luar Gedung</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Kapasitas</Label>
                <Input
                  type="number"
                  min={1}
                  value={form.capacity}
                  onChange={(e) =>
                    setForm({ ...form, capacity: Number(e.target.value) })
                  }
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Jenis Ruangan</Label>
                <Select
                  value={form.roomType}
                  onValueChange={(v) =>
                    setForm({
                      ...form,
                      roomType: v as SchoolRoomItem["roomType"],
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CLASSROOM">Classroom</SelectItem>
                    <SelectItem value="LAB">Lab</SelectItem>
                    <SelectItem value="HALL">Hall / Panggung</SelectItem>
                    <SelectItem value="MOSQUE_AREA">Area Masjid</SelectItem>
                    <SelectItem value="LIBRARY">Perpustakaan</SelectItem>
                    <SelectItem value="OTHER">Lainnya</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Status Ketersediaan</Label>
                <Select
                  value={form.status}
                  onValueChange={(v) =>
                    setForm({ ...form, status: v as SchoolRoomItem["status"] })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="AVAILABLE">Available</SelectItem>
                    <SelectItem value="OCCUPIED">Occupied</SelectItem>
                    <SelectItem value="MAINTENANCE">Maintenance</SelectItem>
                    <SelectItem value="UNAVAILABLE">Unavailable</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label>Deskripsi Tambahan</Label>
              <Textarea
                rows={2}
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                placeholder="Fasilitas proyektor, AC, komputer lab, dll..."
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? "Menyimpan..." : "Simpan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
