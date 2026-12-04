"use client";

import { useState, useTransition } from "react";
import { format } from "date-fns";
import { Award, ExternalLink, Loader2, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import {
  deleteAchievementAction,
  saveAchievementAction,
} from "@/services/student-actions";
import { toProtectedFileUrl } from "@/lib/file-url";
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
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";

export interface StudentAchievementItem {
  id: string;
  title: string;
  description: string;
  category:
    | "COMPETITION"
    | "PROGRAMMING"
    | "DESIGN"
    | "SPORTS"
    | "ORGANIZATION"
    | "TRAINING"
    | "CERTIFICATION"
    | "OTHER";
  eventName: string;
  achievedAt: string;
  level: "SCHOOL" | "DISTRICT" | "PROVINCE" | "NATIONAL" | "INTERNATIONAL";
  verificationStatus: "PENDING" | "VERIFIED" | "REJECTED";
  verificationNotes: string | null;
  files: { id: string; fileName: string; fileUrl: string }[];
}

export function AchievementsWorkspace({
  achievements,
  blobUploadEnabled,
}: {
  achievements: StudentAchievementItem[];
  blobUploadEnabled: boolean;
}) {
  void blobUploadEnabled;
  const [isPending, startTransition] = useTransition();
  const [uploading, setUploading] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<StudentAchievementItem | null>(null);
  const [deleteTarget, setDeleteTarget] =
    useState<StudentAchievementItem | null>(null);

  const [form, setForm] = useState<{
    title: string;
    description: string;
    category: StudentAchievementItem["category"];
    eventName: string;
    achievedAt: string;
    level: StudentAchievementItem["level"];
    certificateUrl: string;
    certificateName: string;
  }>({
    title: "",
    description: "",
    category: "COMPETITION",
    eventName: "",
    achievedAt: format(new Date(), "yyyy-MM-dd"),
    level: "SCHOOL",
    certificateUrl: "",
    certificateName: "",
  });

  function openCreate() {
    setEditing(null);
    setForm({
      title: "",
      description: "",
      category: "COMPETITION",
      eventName: "",
      achievedAt: format(new Date(), "yyyy-MM-dd"),
      level: "SCHOOL",
      certificateUrl: "",
      certificateName: "",
    });
    setOpen(true);
  }

  function openEdit(item: StudentAchievementItem) {
    setEditing(item);
    setForm({
      title: item.title,
      description: item.description,
      category: item.category,
      eventName: item.eventName,
      achievedAt: item.achievedAt.slice(0, 10),
      level: item.level,
      certificateUrl: item.files[0]?.fileUrl ?? "",
      certificateName: item.files[0]?.fileName ?? "",
    });
    setOpen(true);
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Foto bukti prestasi wajib berupa gambar (JPG, PNG, atau WEBP).");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = (await res.json()) as {
        url?: string;
        fileName?: string;
        error?: string;
      };
      if (!res.ok || !data.url) {
        toast.error(data.error ?? "Gagal mengunggah foto bukti");
        return;
      }
      setForm((f) => ({
        ...f,
        certificateUrl: data.url!,
        certificateName: data.fileName ?? file.name,
      }));
      toast.success("Foto bukti prestasi berhasil diunggah");
    } finally {
      setUploading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.certificateUrl.trim()) {
      toast.error("Wajib melampirkan foto bukti prestasi / sertifikat terlebih dahulu.");
      return;
    }
    startTransition(async () => {
      const res = await saveAchievementAction(form, editing?.id);
      if (!res.success) {
        toast.error(res.error ?? "Gagal menyimpan pencapaian");
        return;
      }
      toast.success(
        editing
          ? "Pencapaian diperbarui (menunggu verifikasi)"
          : "Pencapaian ditambahkan"
      );
      setOpen(false);
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Pencapaian Non-Akademik
          </h1>
          <p className="text-sm text-muted-foreground">
            Catat lomba, programming, desain, olahraga, organisasi, dan
            sertifikasi pribadi Anda. Hanya Anda dan guru pengajar yang dapat
            melihatnya.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-1.5 h-4 w-4" />
          Tambah Pencapaian
        </Button>
      </div>

      {achievements.length === 0 ? (
        <EmptyState
          icon={Award}
          title="Belum ada pencapaian dicatat"
          description="Tambahkan sertifikat kompetisi, pelatihan, organisasi, atau karya Anda."
          action={
            <Button onClick={openCreate}>Catat Pencapaian Pertama</Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {achievements.map((a) => (
            <div
              key={a.id}
              className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 space-y-3"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge value={a.verificationStatus} />
                    <Badge variant="secondary">{a.category}</Badge>
                    <Badge variant="outline">{a.level}</Badge>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={() => openEdit(a)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-destructive"
                      onClick={() => setDeleteTarget(a)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
                <h3 className="mt-3 font-semibold">{a.title}</h3>
                <p className="text-xs text-muted-foreground">
                  {a.eventName} &middot;{" "}
                  {format(new Date(a.achievedAt), "dd MMM yyyy")}
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  {a.description}
                </p>
                {a.verificationNotes ? (
                  <p className="mt-2 rounded bg-secondary/60 px-2.5 py-1.5 text-xs text-muted-foreground">
                    Catatan sekolah: {a.verificationNotes}
                  </p>
                ) : null}
              </div>

              {a.files.length > 0 ? (
                <div className="border-t border-border pt-3">
                  <Button asChild size="sm" variant="outline">
                    <a
                      href={toProtectedFileUrl(a.files[0]!.fileUrl, {
                        download: true,
                        name: a.files[0]!.fileName,
                      })}
                      download={a.files[0]!.fileName}
                    >
                      <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                      Unduh Sertifikat / Bukti
                    </a>
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Ubah Pencapaian" : "Tambah Pencapaian Non-Akademik"}
            </DialogTitle>
            <DialogDescription>
              Pihak sekolah dapat memverifikasi bukti sertifikat yang Anda
              lampirkan.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="space-y-1">
              <Label>Judul Pencapaian</Label>
              <Input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Contoh: Juara 1 Lomba Desain Poster"
                required
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Kategori</Label>
                <Select
                  value={form.category}
                  onValueChange={(v) =>
                    setForm({
                      ...form,
                      category: v as StudentAchievementItem["category"],
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="COMPETITION">Perlombaan</SelectItem>
                    <SelectItem value="PROGRAMMING">Programming</SelectItem>
                    <SelectItem value="DESIGN">Desain</SelectItem>
                    <SelectItem value="SPORTS">Olahraga</SelectItem>
                    <SelectItem value="ORGANIZATION">Organisasi</SelectItem>
                    <SelectItem value="TRAINING">Pelatihan</SelectItem>
                    <SelectItem value="CERTIFICATION">Sertifikasi</SelectItem>
                    <SelectItem value="OTHER">Lainnya</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label>Tingkat</Label>
                <Select
                  value={form.level}
                  onValueChange={(v) =>
                    setForm({
                      ...form,
                      level: v as StudentAchievementItem["level"],
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="SCHOOL">Sekolah</SelectItem>
                    <SelectItem value="DISTRICT">Kota / Kabupaten</SelectItem>
                    <SelectItem value="PROVINCE">Provinsi</SelectItem>
                    <SelectItem value="NATIONAL">Nasional</SelectItem>
                    <SelectItem value="INTERNATIONAL">Internasional</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Nama Kegiatan / Penyelenggara</Label>
                <Input
                  value={form.eventName}
                  onChange={(e) =>
                    setForm({ ...form, eventName: e.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Tanggal Pencapaian</Label>
                <Input
                  type="date"
                  value={form.achievedAt}
                  onChange={(e) =>
                    setForm({ ...form, achievedAt: e.target.value })
                  }
                  required
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label>Deskripsi</Label>
              <Textarea
                rows={3}
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                required
              />
            </div>

            <div className="space-y-2">
              <Label>Foto Bukti Prestasi / Sertifikat (Wajib)</Label>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted/30 px-3 py-3 text-xs font-medium hover:bg-muted/50 transition-colors">
                {uploading ? (
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                ) : (
                  <Upload className="h-4 w-4 text-primary" />
                )}
                <span>
                  {uploading
                    ? "Mengunggah foto..."
                    : form.certificateUrl
                      ? `Ganti Foto Bukti (${form.certificateName || "Terlampir"})`
                      : "Unggah Foto Bukti (JPG, JPEG, PNG, WEBP)"}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  className="sr-only"
                  onChange={handleFileUpload}
                  disabled={uploading}
                />
              </label>
              {form.certificateUrl ? (
                <div className="rounded-lg border border-border bg-background p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={form.certificateUrl}
                    alt="Pratinjau foto bukti prestasi"
                    className="max-h-36 w-full rounded object-contain"
                  />
                </div>
              ) : null}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending || uploading}>
                {isPending ? "Menyimpan..." : "Simpan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Apakah kamu yakin ingin menghapus pencapaian ini?"
        description={`Hapus pencapaian "${deleteTarget?.title}"?`}
        confirmLabel="Ya, Hapus"
        loading={isPending}
        onConfirm={() => {
          if (!deleteTarget) return;
          startTransition(async () => {
            await deleteAchievementAction(deleteTarget.id);
            toast.success("Pencapaian dihapus");
            setDeleteTarget(null);
          });
        }}
      />
    </div>
  );
}
