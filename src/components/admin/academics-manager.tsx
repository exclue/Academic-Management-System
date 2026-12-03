"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowRight, Eye, EyeOff, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import {
  createClassroomAction,
  bulkDeleteSubjectsAction,
  createSubjectAction,
  deleteClassroomAction,
  setSubjectActiveAction,
} from "@/services/admin-actions";
import {
  BulkActionBar,
  BulkDeleteDialog,
} from "@/components/shared/bulk-action-bar";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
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
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface AcademicsManagerProps {
  currentYear: { id: string; name: string } | null;
  majors: { id: string; code: string; name: string; description: string | null }[];
  gradeLevels: { id: string; code: string; name: string }[];
  classrooms: {
    id: string;
    name: string;
    majorCode: string;
    gradeCode: string;
    capacity: number;
    studentCount: number;
    homeroomName: string | null;
  }[];
  subjects: {
    id: string;
    code: string;
    name: string;
    category: string | null;
    majorCode: string | null;
    defaultWeight: number;
    isActive: boolean;
    usage: {
      teachers: number;
      assignments: number;
      grades: number;
      schedules: number;
    };
  }[];
  teachers: { id: string; name: string }[];
}

export function AcademicsManager({
  currentYear,
  majors,
  gradeLevels,
  classrooms,
  subjects,
  teachers,
}: AcademicsManagerProps) {
  const [isPending, startTransition] = useTransition();
  const [deleteClassTarget, setDeleteClassTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);

  const [classForm, setClassForm] = useState({
    name: "",
    majorId: majors[0]?.id ?? "",
    gradeLevelId: gradeLevels[0]?.id ?? "",
    homeroomTeacherId: "",
    capacity: 36,
  });

  const [subjForm, setSubjForm] = useState({
    code: "",
    name: "",
    category: "Kejuruan",
    majorId: "",
    defaultWeight: 1.0,
  });

  function handleCreateClassroom(e: React.FormEvent) {
    e.preventDefault();
    if (!currentYear) {
      toast.error("Buat tahun ajaran aktif terlebih dahulu.");
      return;
    }
    startTransition(async () => {
      const res = await createClassroomAction({
        ...classForm,
        academicYearId: currentYear.id,
        homeroomTeacherId: classForm.homeroomTeacherId || null,
      });
      if (!res.success) {
        toast.error(res.error ?? "Gagal menambah kelas");
        return;
      }
      setClassForm((f) => ({ ...f, name: "" }));
      toast.success("Rombongan belajar ditambahkan");
    });
  }

  const [selectedSubjects, setSelectedSubjects] = useState<Set<string>>(
    new Set()
  );
  const [deleteSubjectIds, setDeleteSubjectIds] = useState<string[] | null>(
    null
  );

  function toggleSubject(id: string, on: boolean) {
    setSelectedSubjects((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function handleSetActive(ids: string[], isActive: boolean) {
    startTransition(async () => {
      const res = await setSubjectActiveAction(ids, isActive);
      if (!res.success) {
        toast.error(res.error ?? "Gagal mengubah status mapel");
        return;
      }
      setSelectedSubjects(new Set());
      toast.success(
        isActive
          ? `${res.data?.updated ?? ids.length} mapel diaktifkan`
          : `${res.data?.updated ?? ids.length} mapel dinonaktifkan`
      );
    });
  }

  function handleDeleteSubjects() {
    if (!deleteSubjectIds) return;
    startTransition(async () => {
      const res = await bulkDeleteSubjectsAction(deleteSubjectIds);
      setDeleteSubjectIds(null);
      const blocked = res.data?.blocked ?? [];
      if (!res.success) {
        toast.error(res.error ?? "Gagal menghapus mapel");
        return;
      }
      setSelectedSubjects(new Set());
      toast.success(
        `${res.data?.deleted ?? 0} mapel dihapus${
          blocked.length > 0
            ? `, ${blocked.length} dilewati karena sudah punya tugas/nilai (${blocked
                .map((b) => b.name)
                .join(", ")}). Nonaktifkan saja.`
            : ""
        }`
      );
    });
  }

  function handleCreateSubject(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createSubjectAction({
        ...subjForm,
        majorId: subjForm.majorId || null,
      });
      if (!res.success) {
        toast.error(res.error ?? "Gagal menambah mata pelajaran");
        return;
      }
      setSubjForm((f) => ({ ...f, code: "", name: "" }));
      toast.success("Mata pelajaran ditambahkan");
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Jurusan, Kelas &amp; Mata Pelajaran
        </h1>
        <p className="text-sm text-muted-foreground">
          Konfigurasi jumlah rombongan belajar per jurusan (DKV, RPL, MP, AKL,
          BR) dan tingkat (X, XI, XII) pada TA {currentYear?.name ?? "—"}.
        </p>
      </div>

      <Tabs defaultValue="classrooms">
        <TabsList>
          <TabsTrigger value="classrooms">
            Rombongan Belajar ({classrooms.length})
          </TabsTrigger>
          <TabsTrigger value="subjects">
            Mata Pelajaran ({subjects.length})
          </TabsTrigger>
          <TabsTrigger value="majors">Jurusan ({majors.length})</TabsTrigger>
        </TabsList>

        {/* Classrooms Tab */}
        <TabsContent value="classrooms" className="mt-4 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Tambah Kelas Baru (Rombel Fleksibel)
              </CardTitle>
              <CardDescription>
                Setiap jurusan dan angkatan dapat memiliki jumlah kelas yang
                berbeda sesuai kondisi aktual sekolah.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleCreateClassroom}
                className="grid gap-3 sm:grid-cols-6 items-end"
              >
                <div className="space-y-1 sm:col-span-2">
                  <Label>Nama Kelas</Label>
                  <Input
                    placeholder="Contoh: X RPL 3"
                    value={classForm.name}
                    onChange={(e) =>
                      setClassForm({ ...classForm, name: e.target.value })
                    }
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Jurusan</Label>
                  <Select
                    value={classForm.majorId}
                    onValueChange={(v) =>
                      setClassForm({ ...classForm, majorId: v })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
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
                <div className="space-y-1">
                  <Label>Tingkat</Label>
                  <Select
                    value={classForm.gradeLevelId}
                    onValueChange={(v) =>
                      setClassForm({ ...classForm, gradeLevelId: v })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {gradeLevels.map((g) => (
                        <SelectItem key={g.id} value={g.id}>
                          {g.code}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Wali Kelas</Label>
                  <Select
                    value={classForm.homeroomTeacherId || "NONE"}
                    onValueChange={(v) =>
                      setClassForm({
                        ...classForm,
                        homeroomTeacherId: v === "NONE" ? "" : v,
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Opsional" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">Belum dipilih</SelectItem>
                      {teachers.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button type="submit" disabled={isPending}>
                  <Plus className="mr-1.5 h-4 w-4" />
                  Tambah
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {classrooms.map((c) => (
              <div
                key={c.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold">{c.name}</h3>
                      <Badge variant="secondary">{c.majorCode}</Badge>
                      <Badge variant="outline">{c.gradeCode}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <Users className="h-3 w-3" />
                      {c.studentCount} / {c.capacity} siswa
                      {c.homeroomName ? (
                        <span className="ml-1 font-semibold text-primary">
                          · Wali: {c.homeroomName}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive h-7 w-7 shrink-0"
                    disabled={isPending}
                    onClick={() =>
                      setDeleteClassTarget({ id: c.id, name: c.name })
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>

                <div className="border-t border-border pt-2.5 flex justify-end">
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/admin/academics/classrooms/${c.id}`}>
                      Kelola Siswa &amp; Absen
                      <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <ConfirmDialog
            open={Boolean(deleteClassTarget)}
            onOpenChange={(o) => !o && setDeleteClassTarget(null)}
            title={`Apakah kamu yakin ingin menghapus kelas ${deleteClassTarget?.name ?? ""}?`}
            description="Pastikan tidak ada siswa aktif maupun penugasan yang masih terikat pada kelas ini."
            confirmLabel="Ya, Hapus Kelas"
            loading={isPending}
            onConfirm={() => {
              if (!deleteClassTarget) return;
              startTransition(async () => {
                const res = await deleteClassroomAction(deleteClassTarget.id);
                setDeleteClassTarget(null);
                if (!res.success) toast.error(res.error);
                else toast.success("Kelas dihapus");
              });
            }}
          />
        </TabsContent>

        {/* Subjects Tab */}
        <TabsContent value="subjects" className="mt-4 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Tambah Mata Pelajaran</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleCreateSubject}
                className="grid gap-3 sm:grid-cols-6 items-end"
              >
                <div className="space-y-1">
                  <Label>Kode</Label>
                  <Input
                    placeholder="KODE"
                    value={subjForm.code}
                    onChange={(e) =>
                      setSubjForm({ ...subjForm, code: e.target.value })
                    }
                    required
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label>Nama Mapel</Label>
                  <Input
                    placeholder="Nama mata pelajaran"
                    value={subjForm.name}
                    onChange={(e) =>
                      setSubjForm({ ...subjForm, name: e.target.value })
                    }
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Jurusan (opsional)</Label>
                  <Select
                    value={subjForm.majorId || "ALL"}
                    onValueChange={(v) =>
                      setSubjForm({ ...subjForm, majorId: v === "ALL" ? "" : v })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">Umum (Semua)</SelectItem>
                      {majors.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.code}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Bobot Default</Label>
                  <Input
                    type="number"
                    step="0.1"
                    min="0.1"
                    max="10"
                    value={subjForm.defaultWeight}
                    onChange={(e) =>
                      setSubjForm({
                        ...subjForm,
                        defaultWeight: Number(e.target.value),
                      })
                    }
                  />
                </div>
                <Button type="submit" disabled={isPending}>
                  <Plus className="mr-1.5 h-4 w-4" />
                  Simpan
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              Daftar ini dipakai di penugasan guru, jadwal ruangan, dan tugas.
              Mapel nonaktif tidak muncul di pilihan baru.
            </p>
            {subjects.length > 0 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setSelectedSubjects(
                    selectedSubjects.size === subjects.length
                      ? new Set()
                      : new Set(subjects.map((x) => x.id))
                  )
                }
              >
                {selectedSubjects.size === subjects.length
                  ? "Batal pilih semua"
                  : "Pilih semua"}
              </Button>
            ) : null}
          </div>

          {subjects.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              Belum ada mata pelajaran. Tambahkan lewat form di atas.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {subjects.map((s) => {
                const checked = selectedSubjects.has(s.id);
                const inUse = s.usage.assignments > 0 || s.usage.grades > 0;
                return (
                  <div
                    key={s.id}
                    className={`rounded-xl border bg-card p-4 transition-colors ${
                      checked ? "border-primary bg-accent/40" : "border-border"
                    } ${s.isActive ? "" : "opacity-60"}`}
                  >
                    <div className="flex items-start gap-3">
                      <Checkbox
                        className="mt-1"
                        checked={checked}
                        onCheckedChange={(c) => toggleSubject(s.id, Boolean(c))}
                        aria-label={`Pilih ${s.name}`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-primary">
                            {s.code}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {!s.isActive ? (
                              <Badge variant="secondary">Nonaktif</Badge>
                            ) : null}
                            <Badge variant="outline">
                              {s.majorCode ?? s.category ?? "Umum"}
                            </Badge>
                          </div>
                        </div>
                        <p className="mt-1.5 font-medium break-words">
                          {s.name}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Bobot {s.defaultWeight}x · {s.usage.teachers} guru ·{" "}
                          {s.usage.schedules} jadwal · {s.usage.assignments}{" "}
                          tugas
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 flex justify-end gap-1 border-t border-border pt-2.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isPending}
                        onClick={() => handleSetActive([s.id], !s.isActive)}
                      >
                        {s.isActive ? (
                          <EyeOff className="mr-1.5 h-3.5 w-3.5" />
                        ) : (
                          <Eye className="mr-1.5 h-3.5 w-3.5" />
                        )}
                        {s.isActive ? "Nonaktifkan" : "Aktifkan"}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        disabled={isPending || inUse}
                        title={
                          inUse
                            ? "Sudah dipakai di tugas/nilai. Nonaktifkan saja."
                            : "Hapus mapel"
                        }
                        onClick={() => setDeleteSubjectIds([s.id])}
                      >
                        <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                        Hapus
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <BulkActionBar
            count={selectedSubjects.size}
            total={subjects.length}
            onSelectAll={() =>
              setSelectedSubjects(new Set(subjects.map((x) => x.id)))
            }
            onClear={() => setSelectedSubjects(new Set())}
          >
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isPending}
              onClick={() => handleSetActive([...selectedSubjects], false)}
            >
              <EyeOff className="mr-1.5 h-4 w-4" />
              Nonaktifkan
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isPending}
              onClick={() => setDeleteSubjectIds([...selectedSubjects])}
            >
              <Trash2 className="mr-1.5 h-4 w-4" />
              Hapus {selectedSubjects.size}
            </Button>
          </BulkActionBar>

          <BulkDeleteDialog
            open={Boolean(deleteSubjectIds)}
            onOpenChange={(o) => !o && setDeleteSubjectIds(null)}
            count={deleteSubjectIds?.length ?? 0}
            loading={isPending}
            title={`Hapus ${deleteSubjectIds?.length ?? 0} mata pelajaran?`}
            description="Penugasan guru untuk mapel ini ikut terhapus dan jadwal ruangannya dilepas. Mapel yang sudah punya tugas atau nilai akan dilewati."
            confirmLabel="Ya, Hapus Mapel"
            onConfirm={handleDeleteSubjects}
          />
        </TabsContent>

        {/* Majors Tab */}
        <TabsContent value="majors" className="mt-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {majors.map((m) => (
              <Card key={m.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-lg">{m.code}</CardTitle>
                    <Badge variant="secondary">Aktif</Badge>
                  </div>
                  <CardDescription className="font-medium text-foreground">
                    {m.name}
                  </CardDescription>
                </CardHeader>
                <CardContent className="text-sm text-muted-foreground">
                  {m.description}
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
