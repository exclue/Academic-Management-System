"use client";

import { useState, useTransition } from "react";
import { format } from "date-fns";
import { Megaphone, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createAnnouncementByAdminAction,
  deleteAnnouncementByAdminAction,
} from "@/services/admin-actions";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/shared/status-badge";

export function AdminAnnouncementsClient({
  announcements,
  majors,
  gradeLevels,
  classrooms,
  teachers,
}: {
  announcements: {
    id: string;
    title: string;
    content: string;
    targetType: string;
    priority: string;
    publishAt: string;
    expiresAt: string | null;
  }[];
  majors: { id: string; code: string }[];
  gradeLevels: { id: string; code: string }[];
  classrooms: { id: string; name: string }[];
  teachers: { id: string; name: string }[];
}) {
  const [isPending, startTransition] = useTransition();
  const [confirmDeleteAnn, setConfirmDeleteAnn] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [form, setForm] = useState({
    title: "",
    content: "",
    targetType: "ALL_SCHOOL" as
      | "ALL_SCHOOL"
      | "ALL_STUDENTS"
      | "ALL_TEACHERS"
      | "MAJOR"
      | "GRADE_LEVEL"
      | "CLASSROOM"
      | "TEACHER",
    targetMajorId: "",
    targetGradeLevelId: "",
    targetClassroomId: "",
    targetTeacherId: "",
    priority: "NORMAL" as "NORMAL" | "IMPORTANT" | "URGENT",
    expiresAt: "",
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createAnnouncementByAdminAction({
        ...form,
        targetMajorId: form.targetMajorId || null,
        targetGradeLevelId: form.targetGradeLevelId || null,
        targetClassroomId: form.targetClassroomId || null,
        targetTeacherId: form.targetTeacherId || null,
        expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
        isPublished: true,
      });
      if (!res.success) {
        toast.error(res.error ?? "Gagal menerbitkan pengumuman");
        return;
      }
      setForm((f) => ({ ...f, title: "", content: "" }));
      toast.success("Pengumuman diterbitkan");
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Pengumuman Sekolah</h1>
        <p className="text-sm text-muted-foreground">
          Kirim pengumuman ke seluruh sekolah atau kelompok spesifik (siswa,
          guru, jurusan, angkatan, kelas, atau guru tertentu).
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Buat Pengumuman Baru</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1 sm:col-span-2">
                <Label>Judul</Label>
                <Input
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Prioritas</Label>
                <Select
                  value={form.priority}
                  onValueChange={(v) =>
                    setForm({ ...form, priority: v as typeof form.priority })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NORMAL">Normal</SelectItem>
                    <SelectItem value="IMPORTANT">Important</SelectItem>
                    <SelectItem value="URGENT">Urgent</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1">
                <Label>Target Penerima</Label>
                <Select
                  value={form.targetType}
                  onValueChange={(v) =>
                    setForm({ ...form, targetType: v as typeof form.targetType })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL_SCHOOL">Seluruh Sekolah</SelectItem>
                    <SelectItem value="ALL_STUDENTS">Semua Siswa</SelectItem>
                    <SelectItem value="ALL_TEACHERS">Semua Guru</SelectItem>
                    <SelectItem value="MAJOR">Jurusan Tertentu</SelectItem>
                    <SelectItem value="GRADE_LEVEL">
                      Angkatan Tertentu
                    </SelectItem>
                    <SelectItem value="CLASSROOM">Kelas Tertentu</SelectItem>
                    <SelectItem value="TEACHER">Guru Tertentu</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {form.targetType === "MAJOR" ? (
                <div className="space-y-1">
                  <Label>Pilih Jurusan</Label>
                  <Select
                    value={form.targetMajorId}
                    onValueChange={(v) =>
                      setForm({ ...form, targetMajorId: v })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih Jurusan" />
                    </SelectTrigger>
                    <SelectContent>
                      {majors.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.code}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}

              {form.targetType === "GRADE_LEVEL" ? (
                <div className="space-y-1">
                  <Label>Pilih Angkatan</Label>
                  <Select
                    value={form.targetGradeLevelId}
                    onValueChange={(v) =>
                      setForm({ ...form, targetGradeLevelId: v })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih Tingkat" />
                    </SelectTrigger>
                    <SelectContent>
                      {gradeLevels.map((g) => (
                        <SelectItem key={g.id} value={g.id}>
                          Kelas {g.code}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}

              {form.targetType === "CLASSROOM" ? (
                <div className="space-y-1">
                  <Label>Pilih Kelas</Label>
                  <Select
                    value={form.targetClassroomId}
                    onValueChange={(v) =>
                      setForm({ ...form, targetClassroomId: v })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih Kelas" />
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
              ) : null}

              {form.targetType === "TEACHER" ? (
                <div className="space-y-1">
                  <Label>Pilih Guru</Label>
                  <Select
                    value={form.targetTeacherId}
                    onValueChange={(v) =>
                      setForm({ ...form, targetTeacherId: v })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih Guru" />
                    </SelectTrigger>
                    <SelectContent>
                      {teachers.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}

              <div className="space-y-1">
                <Label>Kedaluwarsa (opsional)</Label>
                <Input
                  type="datetime-local"
                  value={form.expiresAt}
                  onChange={(e) =>
                    setForm({ ...form, expiresAt: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label>Isi Pengumuman</Label>
              <Textarea
                rows={3}
                value={form.content}
                onChange={(e) => setForm({ ...form, content: e.target.value })}
                required
              />
            </div>

            <Button type="submit" disabled={isPending}>
              <Plus className="mr-1.5 h-4 w-4" />
              Terbitkan Pengumuman
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="divide-y divide-border rounded-xl border border-border bg-card">
        {announcements.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            <Megaphone className="mx-auto mb-2 h-5 w-5" />
            Belum ada pengumuman.
          </div>
        ) : (
          announcements.map((a) => (
            <div
              key={a.id}
              className="flex items-start justify-between gap-4 p-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge value={a.priority} />
                  <Badge variant="outline">{a.targetType}</Badge>
                  <span className="font-semibold text-sm">{a.title}</span>
                </div>
                <p className="text-sm text-muted-foreground">{a.content}</p>
                <p className="text-xs text-muted-foreground">
                  Terbit: {format(new Date(a.publishAt), "dd MMM yyyy, HH:mm")}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="text-destructive"
                disabled={isPending}
                onClick={() =>
                  setConfirmDeleteAnn({ id: a.id, title: a.title })
                }
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmDeleteAnn)}
        onOpenChange={(o) => !o && setConfirmDeleteAnn(null)}
        title={`Apakah kamu yakin ingin menghapus pengumuman "${confirmDeleteAnn?.title ?? ""}"?`}
        description="Pengumuman yang dihapus tidak lagi terlihat di dashboard guru maupun siswa."
        confirmLabel="Ya, Hapus Pengumuman"
        loading={isPending}
        onConfirm={() => {
          if (!confirmDeleteAnn) return;
          startTransition(async () => {
            await deleteAnnouncementByAdminAction(confirmDeleteAnn.id);
            toast.success("Pengumuman dihapus");
            setConfirmDeleteAnn(null);
          });
        }}
      />
    </div>
  );
}
