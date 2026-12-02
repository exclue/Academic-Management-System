"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { saveTeacherAssignmentAction } from "@/services/teacher-actions";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface TeachingOption {
  subjectId: string;
  subjectName: string;
  classroomId: string;
  classroomName: string;
}

interface SemesterOption {
  id: string;
  label: string;
  isCurrent: boolean;
}

interface TeacherAssignmentFormProps {
  assignmentId?: string;
  teachingOptions: TeachingOption[];
  semesters: SemesterOption[];
  blobUploadEnabled: boolean;
  initialValues?: {
    title: string;
    description: string;
    instructions: string;
    subjectId: string;
    semesterId: string;
    classroomIds: string[];
    startAt: string;
    dueDate: string;
    maxScore: number;
    weight: number;
    assignmentType: "HOMEWORK" | "QUIZ" | "PROJECT" | "EXAM" | "PRACTICE";
    submissionType: "BOTH" | "FILE_ONLY" | "TEXT_ONLY";
    latePolicy: "DISALLOW" | "ALLOW_WITH_PENALTY" | "ALLOW_NO_PENALTY";
    latePenaltyPercent: number;
    status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
    attachmentUrl: string;
    attachmentName: string;
  };
}

export function TeacherAssignmentForm({
  assignmentId,
  teachingOptions,
  semesters,
  blobUploadEnabled,
  initialValues,
}: TeacherAssignmentFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [uploading, setUploading] = useState(false);

  const uniqueSubjects = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of teachingOptions) map.set(o.subjectId, o.subjectName);
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [teachingOptions]);

  const defaultSemester =
    semesters.find((s) => s.isCurrent)?.id ?? semesters[0]?.id ?? "";

  const [form, setForm] = useState(
    initialValues ?? {
      title: "",
      description: "",
      instructions: "",
      subjectId: uniqueSubjects[0]?.id ?? "",
      semesterId: defaultSemester,
      classroomIds: [] as string[],
      startAt: "",
      dueDate: "",
      maxScore: 100,
      weight: 1.0,
      assignmentType: "HOMEWORK" as const,
      submissionType: "BOTH" as const,
      latePolicy: "ALLOW_WITH_PENALTY" as const,
      latePenaltyPercent: 10,
      status: "PUBLISHED" as const,
      attachmentUrl: "",
      attachmentName: "",
    }
  );

  const availableClassrooms = useMemo(() => {
    return teachingOptions.filter((o) => o.subjectId === form.subjectId);
  }, [teachingOptions, form.subjectId]);

  function toggleClass(cid: string) {
    setForm((f) => ({
      ...f,
      classroomIds: f.classroomIds.includes(cid)
        ? f.classroomIds.filter((id) => id !== cid)
        : [...f.classroomIds, cid],
    }));
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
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
        toast.error(data.error ?? "Unggah lampiran gagal");
        return;
      }
      setForm((f) => ({
        ...f,
        attachmentUrl: data.url!,
        attachmentName: data.fileName ?? file.name,
      }));
      toast.success("Lampiran tugas berhasil diunggah");
    } finally {
      setUploading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveTeacherAssignmentAction(
        {
          ...form,
          startAt: form.startAt
            ? new Date(form.startAt).toISOString()
            : undefined,
          dueDate: new Date(form.dueDate).toISOString(),
        },
        assignmentId
      );
      if (!res.success) {
        toast.error(res.error ?? "Gagal menyimpan tugas");
        return;
      }
      toast.success(
        assignmentId
          ? "Tugas diperbarui"
          : "Tugas berhasil dibuat & kolom nilai otomatis ditambahkan!"
      );
      router.push("/teacher/assignments");
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {assignmentId ? "Ubah Tugas" : "Buat Tugas Multi-Kelas"}
        </CardTitle>
        <CardDescription>
          Pilih satu atau beberapa kelas sekaligus. Setiap kelas tetap memiliki
          daftar pengumpulan dan penilaian terpisah di Buku Nilai.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Judul Tugas</Label>
            <Input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Contoh: Proyek Normalisasi Basis Data"
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Mata Pelajaran</Label>
              <Select
                value={form.subjectId}
                onValueChange={(v) =>
                  setForm({ ...form, subjectId: v, classroomIds: [] })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih Mapel" />
                </SelectTrigger>
                <SelectContent>
                  {uniqueSubjects.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Semester</Label>
              <Select
                value={form.semesterId}
                onValueChange={(v) => setForm({ ...form, semesterId: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {semesters.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Status Publikasi</Label>
              <Select
                value={form.status}
                onValueChange={(v) =>
                  setForm({
                    ...form,
                    status: v as "DRAFT" | "PUBLISHED" | "ARCHIVED",
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PUBLISHED">Published</SelectItem>
                  <SelectItem value="DRAFT">Draft</SelectItem>
                  <SelectItem value="ARCHIVED">Archived</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Multi-class Target Selector */}
          <div className="space-y-2">
            <Label>Kelas Tujuan (Multi-Pilih)</Label>
            {availableClassrooms.length === 0 ? (
              <p className="text-xs text-destructive">
                Anda belum memiliki penugasan kelas untuk mata pelajaran ini.
              </p>
            ) : (
              <div className="flex flex-wrap gap-3 rounded-lg border border-border p-3">
                {availableClassrooms.map((cls) => (
                  <label
                    key={cls.classroomId}
                    className="inline-flex items-center gap-2 text-sm cursor-pointer"
                  >
                    <Checkbox
                      checked={form.classroomIds.includes(cls.classroomId)}
                      onCheckedChange={() => toggleClass(cls.classroomId)}
                    />
                    <span>{cls.classroomName}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div className="space-y-1.5">
              <Label>Mulai Tersedia</Label>
              <Input
                type="datetime-local"
                value={form.startAt}
                onChange={(e) => setForm({ ...form, startAt: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Deadline</Label>
              <Input
                type="datetime-local"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Nilai Maksimal</Label>
              <Input
                type="number"
                min={1}
                max={1000}
                value={form.maxScore}
                onChange={(e) =>
                  setForm({ ...form, maxScore: Number(e.target.value) })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Bobot Penilaian</Label>
              <Input
                type="number"
                step="0.1"
                min="0.1"
                max="10"
                value={form.weight}
                onChange={(e) =>
                  setForm({ ...form, weight: Number(e.target.value) })
                }
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Kategori Tugas</Label>
              <Select
                value={form.assignmentType}
                onValueChange={(v) =>
                  setForm({
                    ...form,
                    assignmentType: v as typeof form.assignmentType,
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="HOMEWORK">Tugas Harian</SelectItem>
                  <SelectItem value="QUIZ">Kuis</SelectItem>
                  <SelectItem value="PROJECT">Proyek</SelectItem>
                  <SelectItem value="EXAM">Ujian</SelectItem>
                  <SelectItem value="PRACTICE">Praktikum</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Jenis Pengumpulan</Label>
              <Select
                value={form.submissionType}
                onValueChange={(v) =>
                  setForm({
                    ...form,
                    submissionType: v as typeof form.submissionType,
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="BOTH">File &amp; Teks</SelectItem>
                  <SelectItem value="FILE_ONLY">Khusus File</SelectItem>
                  <SelectItem value="TEXT_ONLY">Khusus Teks</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Kebijakan Keterlambatan</Label>
              <Select
                value={form.latePolicy}
                onValueChange={(v) =>
                  setForm({
                    ...form,
                    latePolicy: v as typeof form.latePolicy,
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALLOW_WITH_PENALTY">
                    Izinkan (Potongan {form.latePenaltyPercent}%)
                  </SelectItem>
                  <SelectItem value="ALLOW_NO_PENALTY">
                    Izinkan Tanpa Potongan
                  </SelectItem>
                  <SelectItem value="DISALLOW">Tolak Setelah Deadline</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Deskripsi Tugas</Label>
            <Textarea
              rows={3}
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label>Instruksi Pengerjaan</Label>
            <Textarea
              rows={4}
              value={form.instructions}
              onChange={(e) =>
                setForm({ ...form, instructions: e.target.value })
              }
            />
          </div>

          <div className="space-y-2">
            <Label>Lampiran Materi / Soal (Tautan atau Upload)</Label>
            <Input
              type="url"
              value={form.attachmentUrl}
              onChange={(e) =>
                setForm({ ...form, attachmentUrl: e.target.value })
              }
              placeholder="https://..."
            />
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-primary hover:underline">
              {uploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              <span>
                {uploading ? "Mengunggah..." : "Unggah file lampiran"}
              </span>
              <input
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png"
                className="sr-only"
                onChange={handleFileUpload}
                disabled={uploading}
              />
            </label>
          </div>

          <div className="flex gap-3 pt-2">
            <Button type="submit" disabled={isPending || uploading}>
              {isPending ? "Menyimpan..." : "Simpan Tugas"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => router.push("/teacher/assignments")}
            >
              Batal
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
