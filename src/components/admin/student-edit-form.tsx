"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { updateStudentByAdminAction } from "@/services/admin-actions";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Badge } from "@/components/ui/badge";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { StudentStatus } from "@/generated/prisma/client";

interface StudentEditFormProps {
  studentId: string;
  initial: {
    name: string;
    nis: string;
    nisn: string;
    nik: string;
    majorId: string;
    gradeLevelId: string;
    classroomId: string;
    status: StudentStatus;
    counselingNotes: string;
  };
  majors: { id: string; code: string; name: string }[];
  gradeLevels: { id: string; code: string; name: string }[];
  classrooms: {
    id: string;
    name: string;
    majorId: string;
    gradeLevelId: string;
    majorCode: string;
    gradeCode: string;
  }[];
}

export function StudentEditForm({
  studentId,
  initial,
  majors,
  gradeLevels,
  classrooms,
}: StudentEditFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [form, setForm] = useState(initial);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);

  const selectedClassroom = useMemo(
    () => classrooms.find((c) => c.id === form.classroomId) ?? null,
    [classrooms, form.classroomId]
  );

  function executeSave() {
    startTransition(async () => {
      const res = await updateStudentByAdminAction(studentId, {
        ...form,
        classroomId: form.classroomId || null,
      });
      setConfirmSaveOpen(false);
      if (!res.success) {
        toast.error(res.error ?? "Gagal memperbarui data siswa");
        return;
      }
      toast.success("Data siswa diperbarui");
      router.refresh();
    });
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Kelola Data &amp; Penempatan Siswa</CardTitle>
          <CardDescription>
            Memilih Kelas Aktif otomatis menyinkronkan Jurusan dan Tingkat siswa.
            NIK dan catatan konseling BK hanya dapat diakses oleh Super Admin.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setConfirmSaveOpen(true);
            }}
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Nama Lengkap</Label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Status Akademik Siswa</Label>
                <Select
                  value={form.status}
                  onValueChange={(v) =>
                    setForm({ ...form, status: v as StudentStatus })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVE">Aktif</SelectItem>
                    <SelectItem value="INACTIVE">Nonaktif</SelectItem>
                    <SelectItem value="GRADUATED">Lulus</SelectItem>
                    <SelectItem value="TRANSFERRED">Pindah</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>NIS</Label>
                <Input
                  value={form.nis}
                  onChange={(e) => setForm({ ...form, nis: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>NISN</Label>
                <Input
                  value={form.nisn}
                  onChange={(e) => setForm({ ...form, nisn: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>NIK (Terbatas Admin/BK)</Label>
                <Input
                  value={form.nik}
                  onChange={(e) => setForm({ ...form, nik: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Kelas Aktif (Terintegrasi Jurusan &amp; Tingkat)</Label>
              <Select
                value={form.classroomId || "NONE"}
                onValueChange={(v) => {
                  if (v === "NONE") {
                    setForm({ ...form, classroomId: "" });
                  } else {
                    const cls = classrooms.find((c) => c.id === v);
                    setForm({
                      ...form,
                      classroomId: v,
                      majorId: cls?.majorId ?? form.majorId,
                      gradeLevelId: cls?.gradeLevelId ?? form.gradeLevelId,
                    });
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih kelas aktif" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">
                    Belum ditetapkan (atur jurusan &amp; tingkat manual)
                  </SelectItem>
                  {classrooms.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} — {c.majorCode} (Tingkat {c.gradeCode})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedClassroom ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span>Terintegrasi otomatis:</span>
                  <Badge variant="secondary">
                    {selectedClassroom.majorCode}
                  </Badge>
                  <Badge variant="outline">
                    Tingkat {selectedClassroom.gradeCode}
                  </Badge>
                </div>
              ) : null}
            </div>

            {!form.classroomId && (
              <div className="grid gap-4 sm:grid-cols-2 rounded-lg border border-border bg-muted/20 p-3">
                <div className="space-y-1.5">
                  <Label>Jurusan</Label>
                  <Select
                    value={form.majorId}
                    onValueChange={(v) => setForm({ ...form, majorId: v })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {majors.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.code} — {m.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Tingkat</Label>
                  <Select
                    value={form.gradeLevelId}
                    onValueChange={(v) => setForm({ ...form, gradeLevelId: v })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {gradeLevels.map((g) => (
                        <SelectItem key={g.id} value={g.id}>
                          {g.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label>Catatan Konseling BK (Rahasia)</Label>
              <Textarea
                rows={3}
                value={form.counselingNotes}
                onChange={(e) =>
                  setForm({ ...form, counselingNotes: e.target.value })
                }
                placeholder="Catatan pendampingan guru BK (tidak ditampilkan ke siswa lain maupun guru biasa)..."
              />
            </div>

            <Button type="submit" disabled={isPending}>
              {isPending ? "Menyimpan..." : "Simpan Perubahan"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmSaveOpen}
        onOpenChange={setConfirmSaveOpen}
        title={`Apakah kamu yakin ingin menyimpan perubahan data ${form.name}?`}
        description="Data identitas, status akademik, dan penempatan kelas siswa akan diperbarui."
        confirmLabel="Ya, Simpan Perubahan"
        destructive={false}
        loading={isPending}
        onConfirm={executeSave}
      />
    </>
  );
}
