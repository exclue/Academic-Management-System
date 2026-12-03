"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import {
  Eye,
  KeyRound,
  Plus,
  ScanText,
  Trash2,
  UserCheck,
  UserX,
} from "lucide-react";
import { toast } from "sonner";
import {
  bulkDeleteUsersAction,
  createStudentAccountAction,
  resetUserTempPasswordAction,
  softDeleteUserAction,
  toggleUserAccountStatusAction,
} from "@/services/admin-actions";
import { DataTable } from "@/components/shared/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import {
  BulkActionBar,
  BulkDeleteDialog,
} from "@/components/shared/bulk-action-bar";
import { Checkbox } from "@/components/ui/checkbox";
import { StudentScanImportDialog } from "@/components/admin/student-scan-import-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

export interface AdminStudentRow {
  id: string;
  userId: string;
  name: string;
  email: string;
  nis: string;
  nisn: string | null;
  majorCode: string;
  gradeCode: string;
  classroomId: string | null;
  classroomName: string | null;
  cohortYear: number;
  status: string;
  accountStatus: string;
  mustChangePassword: boolean;
}

interface Option {
  id: string;
  name: string;
  code?: string;
}

interface ClassroomOption {
  id: string;
  name: string;
  majorId: string;
  gradeLevelId: string;
  majorCode: string;
  gradeCode: string;
}

interface StudentsManagerProps {
  students: AdminStudentRow[];
  majors: Option[];
  gradeLevels: Option[];
  classrooms: ClassroomOption[];
}

export function StudentsManager({
  students,
  majors,
  gradeLevels,
  classrooms,
}: StudentsManagerProps) {
  const [isPending, startTransition] = useTransition();
  const [majorFilter, setMajorFilter] = useState("ALL");
  const [gradeFilter, setGradeFilter] = useState("ALL");
  const [classroomFilter, setClassroomFilter] = useState("ALL");

  const [createOpen, setCreateOpen] = useState(false);
  const [scanImportOpen, setScanImportOpen] = useState(false);
  const [credentialBanner, setCredentialBanner] = useState<
    { name: string; nis?: string; email: string; tempPassword: string }[] | null
  >(null);

  const [confirmCreateOpen, setConfirmCreateOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState<AdminStudentRow | null>(
    null
  );
  const [confirmToggle, setConfirmToggle] = useState<AdminStudentRow | null>(
    null
  );
  const [confirmDelete, setConfirmDelete] = useState<AdminStudentRow | null>(
    null
  );

  // Classroom-first form state: majorId & gradeLevelId follow classroom automatically
  const defaultClass = classrooms[0];
  const [form, setForm] = useState({
    name: "",
    email: "",
    nis: "",
    nisn: "",
    nik: "",
    classroomId: defaultClass?.id ?? "",
    majorId: defaultClass?.majorId ?? majors[0]?.id ?? "",
    gradeLevelId: defaultClass?.gradeLevelId ?? gradeLevels[0]?.id ?? "",
    cohortYear: new Date().getFullYear(),
  });

  const selectedCreateClassroom = useMemo(
    () => classrooms.find((c) => c.id === form.classroomId) ?? null,
    [classrooms, form.classroomId]
  );

  const visibleStudents = useMemo(() => {
    return students
      .filter((s) => {
        if (majorFilter !== "ALL" && s.majorCode !== majorFilter) return false;
        if (gradeFilter !== "ALL" && s.gradeCode !== gradeFilter) return false;
        if (classroomFilter !== "ALL") {
          if (classroomFilter === "UNASSIGNED") {
            if (s.classroomId !== null) return false;
          } else if (s.classroomId !== classroomFilter) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) =>
        a.name.localeCompare(b.name, "id", { sensitivity: "base" })
      );
  }, [students, majorFilter, gradeFilter, classroomFilter]);

  // pilihan massal disimpan per userId; hanya baris yang tampil (sesuai filter) yang dihitung
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const visibleIds = useMemo(
    () => new Set(visibleStudents.map((s) => s.userId)),
    [visibleStudents]
  );
  const selectedVisible = useMemo(
    () => [...selectedIds].filter((id) => visibleIds.has(id)),
    [selectedIds, visibleIds]
  );
  const allVisibleSelected =
    visibleStudents.length > 0 && selectedVisible.length === visibleStudents.length;

  function toggleOne(userId: string, on: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(userId);
      else next.delete(userId);
      return next;
    });
  }

  function executeBulkDelete() {
    startTransition(async () => {
      const res = await bulkDeleteUsersAction(selectedVisible);
      setBulkDeleteOpen(false);
      if (!res.success) {
        toast.error(res.error ?? "Gagal menghapus akun siswa");
        return;
      }
      setSelectedIds(new Set());
      toast.success(
        `${res.data?.deleted ?? 0} akun siswa dihapus${
          res.data?.skipped ? `, ${res.data.skipped} gagal dihapus` : ""
        }`
      );
    });
  }

  function executeCreateSubmit() {
    startTransition(async () => {
      const res = await createStudentAccountAction({
        ...form,
        classroomId: form.classroomId || null,
      });
      setConfirmCreateOpen(false);
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Gagal membuat akun siswa");
        return;
      }
      setCredentialBanner([
        {
          name: form.name,
          nis: form.nis,
          email: form.email || `${form.nis}@nis.ams.local`,
          tempPassword: res.data.tempPassword,
        },
      ]);
      setCreateOpen(false);
      setForm((prev) => ({
        ...prev,
        name: "",
        email: "",
        nis: "",
        nisn: "",
        nik: "",
      }));
      toast.success("Akun siswa dibuat dengan password awal Student123!");
    });
  }

  function executeResetPassword(row: AdminStudentRow) {
    startTransition(async () => {
      const res = await resetUserTempPasswordAction(row.userId);
      setConfirmReset(null);
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Gagal mereset password");
        return;
      }
      setCredentialBanner([
        {
          name: row.name,
          nis: row.nis,
          email: row.email,
          tempPassword: res.data.tempPassword,
        },
      ]);
      toast.success("Password siswa direset menjadi Student123!");
    });
  }

  const columns: ColumnDef<AdminStudentRow>[] = [
    {
      id: "select",
      header: () => (
        <Checkbox
          aria-label="Pilih semua siswa"
          checked={allVisibleSelected}
          onCheckedChange={(c) =>
            setSelectedIds(
              c ? new Set(visibleStudents.map((s) => s.userId)) : new Set()
            )
          }
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          aria-label={`Pilih ${row.original.name}`}
          checked={selectedIds.has(row.original.userId)}
          onCheckedChange={(c) => toggleOne(row.original.userId, Boolean(c))}
        />
      ),
    },
    {
      id: "absen",
      header: "Absen",
      cell: ({ row }) => (
        <span className="font-mono text-xs text-muted-foreground">
          {String(row.index + 1).padStart(2, "0")}
        </span>
      ),
    },
    {
      accessorKey: "name",
      header: "Siswa (A–Z)",
      cell: ({ row }) => (
        <div>
          <p className="font-medium">{row.original.name}</p>
          <p className="text-xs text-muted-foreground">{row.original.email}</p>
        </div>
      ),
    },
    {
      accessorKey: "nis",
      header: "NIS / NISN",
      cell: ({ row }) => (
        <div className="font-mono text-xs">
          <p>{row.original.nis}</p>
          {row.original.nisn ? (
            <p className="text-muted-foreground">{row.original.nisn}</p>
          ) : null}
        </div>
      ),
    },
    {
      accessorKey: "classroomName",
      header: "Kelas & Jurusan",
      cell: ({ row }) => (
        <div className="text-xs">
          {row.original.classroomId && row.original.classroomName ? (
            <Link
              href={`/admin/academics/classrooms/${row.original.classroomId}`}
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              {row.original.classroomName}
            </Link>
          ) : (
            <p className="font-medium text-muted-foreground">
              Belum ditetapkan
            </p>
          )}
          <p className="text-muted-foreground">
            {row.original.majorCode} &middot; Angkatan {row.original.cohortYear}
          </p>
        </div>
      ),
    },
    {
      accessorKey: "accountStatus",
      header: "Status",
      cell: ({ row }) => (
        <div className="flex flex-col gap-1 items-start">
          <StatusBadge value={row.original.accountStatus} />
          {row.original.mustChangePassword ? (
            <span className="text-[11px] text-amber-700">
              Wajib ganti password
            </span>
          ) : null}
        </div>
      ),
    },
    {
      id: "actions",
      header: () => <span className="sr-only">Aksi</span>,
      cell: ({ row }) => {
        const s = row.original;
        return (
          <div className="flex items-center justify-end gap-1">
            <Button asChild variant="ghost" size="icon" title="Detail & Edit">
              <Link href={`/admin/students/${s.id}`}>
                <Eye className="h-4 w-4" />
              </Link>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              title="Reset password sementara"
              onClick={() => setConfirmReset(s)}
            >
              <KeyRound className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              title={s.accountStatus === "ACTIVE" ? "Nonaktifkan" : "Aktifkan"}
              onClick={() => setConfirmToggle(s)}
            >
              {s.accountStatus === "ACTIVE" ? (
                <UserX className="h-4 w-4 text-destructive" />
              ) : (
                <UserCheck className="h-4 w-4 text-primary" />
              )}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              title="Arsipkan / Hapus"
              className="text-destructive hover:text-destructive"
              onClick={() => setConfirmDelete(s)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Manajemen Akun Siswa
          </h1>
          <p className="text-sm text-muted-foreground">
            Penempatan kelas otomatis mengisi jurusan dan tingkat siswa. Daftar
            diurutkan otomatis A–Z sesuai nomor absen.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setScanImportOpen(true)}>
            <ScanText className="mr-1.5 h-4 w-4" />
            Scan Foto / Impor
          </Button>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            Tambah Siswa
          </Button>
        </div>
      </div>

      {/* Credential Output Banner (Shown Once) */}
      {credentialBanner ? (
        <div className="rounded-xl border border-primary/30 bg-accent/60 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">
              Kredensial Sementara Siswa (Simpan sekarang — ditampilkan sekali)
            </h3>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setCredentialBanner(null)}
            >
              Tutup
            </Button>
          </div>
          <div className="max-h-40 overflow-y-auto space-y-1 text-xs font-mono">
            {credentialBanner.map((c) => (
              <div
                key={c.email}
                className="flex flex-wrap items-center justify-between gap-2 rounded bg-card px-3 py-1.5 border border-border"
              >
                <span>
                  {c.name} {c.nis ? `(NIS: ${c.nis})` : `(${c.email})`}
                </span>
                <span className="font-bold text-primary">{c.tempPassword}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <Select value={classroomFilter} onValueChange={setClassroomFilter}>
          <SelectTrigger className="w-[210px] bg-card">
            <SelectValue placeholder="Semua kelas" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Semua Kelas</SelectItem>
            <SelectItem value="UNASSIGNED">Belum Punya Kelas</SelectItem>
            {classrooms.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name} ({c.majorCode})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={majorFilter} onValueChange={setMajorFilter}>
          <SelectTrigger className="w-[180px] bg-card">
            <SelectValue placeholder="Semua jurusan" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Semua Jurusan</SelectItem>
            {majors.map((m) => (
              <SelectItem key={m.id} value={m.code ?? m.name}>
                {m.code} — {m.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={gradeFilter} onValueChange={setGradeFilter}>
          <SelectTrigger className="w-[150px] bg-card">
            <SelectValue placeholder="Semua tingkat" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Semua Tingkat</SelectItem>
            {gradeLevels.map((g) => (
              <SelectItem key={g.id} value={g.code ?? g.name}>
                {g.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <DataTable
        columns={columns}
        data={visibleStudents}
        searchPlaceholder="Cari nama, email, NIS, atau kelas..."
      />

      <BulkActionBar
        count={selectedVisible.length}
        total={visibleStudents.length}
        onSelectAll={() =>
          setSelectedIds(new Set(visibleStudents.map((s) => s.userId)))
        }
        onClear={() => setSelectedIds(new Set())}
      >
        <Button
          type="button"
          variant="destructive"
          size="sm"
          disabled={isPending}
          onClick={() => setBulkDeleteOpen(true)}
        >
          <Trash2 className="mr-1.5 h-4 w-4" />
          Hapus {selectedVisible.length} akun
        </Button>
      </BulkActionBar>

      <BulkDeleteDialog
        open={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        count={selectedVisible.length}
        loading={isPending}
        title={`Hapus permanen ${selectedVisible.length} akun siswa?`}
        description="Akun, nilai, pengumpulan tugas, dan riwayat kelas siswa terpilih akan dihapus dan tidak bisa dikembalikan."
        confirmLabel={`Ya, Hapus ${selectedVisible.length} Akun`}
        onConfirm={executeBulkDelete}
      />

      {/* Create Single Student Dialog (Classroom-First Integrated) */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Buat Akun Siswa Baru</DialogTitle>
            <DialogDescription>
              Pilih kelas siswa agar jurusan &amp; tingkat terisi otomatis, atau
              kelola langsung di halaman detail kelas.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setConfirmCreateOpen(true);
            }}
            className="space-y-3.5"
          >
            <div className="space-y-1.5">
              <Label>Kelas (Terintegrasi Jurusan &amp; Tingkat)</Label>
              <Select
                value={form.classroomId || "NONE"}
                onValueChange={(v) => {
                  if (v === "NONE") {
                    setForm((f) => ({ ...f, classroomId: "" }));
                  } else {
                    const cls = classrooms.find((c) => c.id === v);
                    setForm((f) => ({
                      ...f,
                      classroomId: v,
                      majorId: cls?.majorId ?? f.majorId,
                      gradeLevelId: cls?.gradeLevelId ?? f.gradeLevelId,
                    }));
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih kelas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">
                    Belum masuk kelas (pilih jurusan &amp; tingkat manual)
                  </SelectItem>
                  {classrooms.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} — {c.majorCode} (Tingkat {c.gradeCode})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedCreateClassroom ? (
                <div className="flex items-center gap-2 pt-0.5 text-xs text-muted-foreground">
                  <span>Terintegrasi otomatis:</span>
                  <Badge variant="secondary">
                    {selectedCreateClassroom.majorCode}
                  </Badge>
                  <Badge variant="outline">
                    Tingkat {selectedCreateClassroom.gradeCode}
                  </Badge>
                </div>
              ) : null}
            </div>

            {!form.classroomId && (
              <div className="grid gap-3 sm:grid-cols-2 rounded-lg border border-border bg-muted/20 p-3">
                <div className="space-y-1">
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

                <div className="space-y-1">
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

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Nama Lengkap</Label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Email (Opsional — login pakai NIS)</Label>
                <Input
                  type="email"
                  placeholder="Otomatis jika dikosongkan"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label>NIS (untuk Login)</Label>
                <Input
                  placeholder="Contoh: 12677"
                  value={form.nis}
                  onChange={(e) => setForm({ ...form, nis: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>NISN (opsional)</Label>
                <Input
                  value={form.nisn}
                  onChange={(e) => setForm({ ...form, nisn: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Angkatan</Label>
                <Input
                  type="number"
                  value={form.cohortYear}
                  onChange={(e) =>
                    setForm({ ...form, cohortYear: Number(e.target.value) })
                  }
                  required
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? "Menyimpan..." : "Buat Akun Siswa"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Scan Photo / Smart Import Dialog */}
      <StudentScanImportDialog
        open={scanImportOpen}
        onOpenChange={setScanImportOpen}
        classrooms={classrooms.map((c) => ({
          id: c.id,
          name: c.name,
          majorCode: c.majorCode,
          gradeCode: c.gradeCode,
        }))}
        onImported={(created) => setCredentialBanner(created)}
      />

      {/* Confirm Create Student */}
      <ConfirmDialog
        open={confirmCreateOpen}
        onOpenChange={setConfirmCreateOpen}
        title="Apakah kamu yakin ingin membuat akun siswa ini?"
        description={`Siswa ${form.name} akan dibuatkan akun dengan password awal Student123!${selectedCreateClassroom ? ` di kelas ${selectedCreateClassroom.name} (${selectedCreateClassroom.majorCode})` : ""}.`}
        confirmLabel="Ya, Buat Akun"
        destructive={false}
        loading={isPending}
        onConfirm={executeCreateSubmit}
      />

      {/* Confirm Reset Password */}
      <ConfirmDialog
        open={Boolean(confirmReset)}
        onOpenChange={(o) => !o && setConfirmReset(null)}
        title={`Apakah kamu yakin ingin mereset password ${confirmReset?.name ?? ""}?`}
        description="Password siswa ini akan direset menjadi Student123! dan sesi login lama akan dihentikan."
        confirmLabel="Ya, Reset ke Student123!"
        loading={isPending}
        onConfirm={() => {
          if (confirmReset) executeResetPassword(confirmReset);
        }}
      />

      {/* Toggle Status Confirm */}
      <ConfirmDialog
        open={Boolean(confirmToggle)}
        onOpenChange={(o) => !o && setConfirmToggle(null)}
        title={
          confirmToggle?.accountStatus === "ACTIVE"
            ? `Apakah kamu yakin ingin menonaktifkan akun ${confirmToggle?.name}?`
            : `Apakah kamu yakin ingin mengaktifkan akun ${confirmToggle?.name}?`
        }
        description={`Status akses masuk untuk ${confirmToggle?.name} akan diubah.`}
        confirmLabel={
          confirmToggle?.accountStatus === "ACTIVE"
            ? "Ya, Nonaktifkan"
            : "Ya, Aktifkan"
        }
        destructive={confirmToggle?.accountStatus === "ACTIVE"}
        loading={isPending}
        onConfirm={() => {
          if (!confirmToggle) return;
          startTransition(async () => {
            await toggleUserAccountStatusAction(
              confirmToggle.userId,
              confirmToggle.accountStatus !== "ACTIVE"
            );
            toast.success("Status akun diperbarui");
            setConfirmToggle(null);
          });
        }}
      />

      {/* Hard Delete Confirm */}
      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title={`Apakah kamu yakin ingin menghapus permanen akun siswa ${confirmDelete?.name ?? ""}?`}
        description={`Seluruh data akun ${confirmDelete?.name} akan dihapus dari sistem secara permanen.`}
        confirmLabel="Ya, Hapus Akun"
        loading={isPending}
        onConfirm={() => {
          if (!confirmDelete) return;
          startTransition(async () => {
            await softDeleteUserAction(confirmDelete.userId);
            toast.success("Akun siswa dihapus");
            setConfirmDelete(null);
          });
        }}
      />
    </div>
  );
}
