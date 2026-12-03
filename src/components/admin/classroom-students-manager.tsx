"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  Eye,
  Plus,
  ScanText,
  Trash2,
  UserMinus,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import {
  assignStudentClassroomAction,
  bulkDeleteUsersAction,
  bulkRemoveStudentsFromClassroomAction,
  createStudentAccountAction,
} from "@/services/admin-actions";
import {
  BulkActionBar,
  BulkDeleteDialog,
} from "@/components/shared/bulk-action-bar";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  StudentScanImportDialog,
  type ClassroomIntegrationOption,
} from "@/components/admin/student-scan-import-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SearchableBlock } from "@/components/shared/searchable-block";

interface ClassroomStudentRow {
  id: string;
  userId: string;
  name: string;
  email: string;
  nis: string;
  nisn: string | null;
  status: string;
  accountStatus: string;
}

interface UnassignedStudentOption {
  id: string;
  name: string;
  nis: string;
  majorCode: string;
  gradeCode: string;
}

export function ClassroomStudentsManager({
  classroom,
  students,
  unassignedStudents,
  allClassrooms,
}: {
  classroom: {
    id: string;
    name: string;
    majorId: string;
    majorCode: string;
    gradeLevelId: string;
    gradeCode: string;
  };
  students: ClassroomStudentRow[];
  unassignedStudents: UnassignedStudentOption[];
  allClassrooms: ClassroomIntegrationOption[];
}) {
  const [isPending, startTransition] = useTransition();
  const [createOpen, setCreateOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [selectedExistingId, setSelectedExistingId] = useState("");
  const [confirmAssignExistingOpen, setConfirmAssignExistingOpen] =
    useState(false);
  const [confirmCreateOpen, setConfirmCreateOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<ClassroomStudentRow | null>(
    null
  );
  const [credentialBanner, setCredentialBanner] = useState<
    { name: string; nis?: string; email: string; tempPassword: string }[] | null
  >(null);

  const [form, setForm] = useState({
    name: "",
    email: "",
    nis: "",
    nisn: "",
    cohortYear: new Date().getFullYear(),
  });

  // pilihan massal: id = student.id (untuk keluarkan), userId dipetakan saat hapus akun
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkMode, setBulkMode] = useState<"remove" | "delete" | null>(null);
  const allSelected =
    students.length > 0 && students.every((s) => selectedIds.has(s.id));
  const selectedStudents = students.filter((s) => selectedIds.has(s.id));

  function toggleStudent(id: string, on: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function executeBulk() {
    if (!bulkMode) return;
    const mode = bulkMode;
    startTransition(async () => {
      if (mode === "remove") {
        const res = await bulkRemoveStudentsFromClassroomAction(
          selectedStudents.map((s) => s.id)
        );
        setBulkMode(null);
        if (!res.success) {
          toast.error(res.error ?? "Gagal mengeluarkan siswa");
          return;
        }
        toast.success(`${res.data?.removed ?? 0} siswa dikeluarkan dari kelas`);
      } else {
        const res = await bulkDeleteUsersAction(
          selectedStudents.map((s) => s.userId)
        );
        setBulkMode(null);
        if (!res.success) {
          toast.error(res.error ?? "Gagal menghapus akun siswa");
          return;
        }
        toast.success(
          `${res.data?.deleted ?? 0} akun siswa dihapus${
            res.data?.skipped ? `, ${res.data.skipped} gagal dihapus` : ""
          }`
        );
      }
      setSelectedIds(new Set());
    });
  }

  function executeCreateStudent() {
    startTransition(async () => {
      const res = await createStudentAccountAction({
        ...form,
        classroomId: classroom.id,
        majorId: classroom.majorId,
        gradeLevelId: classroom.gradeLevelId,
      });
      setConfirmCreateOpen(false);
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Gagal menambah siswa");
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
      setForm({
        name: "",
        email: "",
        nis: "",
        nisn: "",
        cohortYear: new Date().getFullYear(),
      });
      setCreateOpen(false);
      toast.success(`Siswa ditambahkan ke kelas ${classroom.name}`);
    });
  }

  function executeAssignExisting() {
    if (!selectedExistingId) return;
    startTransition(async () => {
      const res = await assignStudentClassroomAction({
        studentId: selectedExistingId,
        classroomId: classroom.id,
      });
      setConfirmAssignExistingOpen(false);
      if (!res.success) {
        toast.error(res.error ?? "Gagal memasukkan siswa ke kelas");
        return;
      }
      setSelectedExistingId("");
      toast.success("Siswa dimasukkan ke kelas");
    });
  }

  const chosenExisting = unassignedStudents.find(
    (s) => s.id === selectedExistingId
  );

  return (
    <div className="space-y-5">
      {/* Action Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => setScanOpen(true)} variant="outline">
            <ScanText className="mr-1.5 h-4 w-4" />
            Scan Foto / Impor Otomatis
          </Button>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            Tambah Siswa ke Kelas Ini
          </Button>
        </div>

        {unassignedStudents.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={selectedExistingId}
              onValueChange={setSelectedExistingId}
            >
              <SelectTrigger className="w-[240px]">
                <SelectValue placeholder="Masukkan siswa tanpa kelas" />
              </SelectTrigger>
              <SelectContent>
                {unassignedStudents.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.name} ({u.nis})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="secondary"
              size="sm"
              disabled={!selectedExistingId || isPending}
              onClick={() => setConfirmAssignExistingOpen(true)}
            >
              <UserPlus className="mr-1.5 h-4 w-4" />
              Masukkan
            </Button>
          </div>
        )}
      </div>

      {/* Credential Output Banner */}
      {credentialBanner ? (
        <div className="rounded-xl border border-primary/30 bg-accent/60 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">
              Kredensial Sementara Siswa Baru (Simpan sekarang — ditampilkan
              sekali)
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

      {/* Roster Table (A-Z) */}
      <SearchableBlock placeholder="Cari nama, NIS, atau email siswa...">
      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        <div className="border-b border-border px-4 py-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">
              Daftar Absensi Siswa ({students.length} siswa)
            </h2>
            <p className="text-xs text-muted-foreground">
              Diurutkan otomatis sesuai absen abjad A–Z.
            </p>
          </div>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  aria-label="Pilih semua siswa"
                  checked={allSelected}
                  onCheckedChange={(c) =>
                    setSelectedIds(
                      c ? new Set(students.map((s) => s.id)) : new Set()
                    )
                  }
                />
              </TableHead>
              <TableHead className="w-20">No. Absen</TableHead>
              <TableHead>Nama Siswa</TableHead>
              <TableHead>NIS / NISN</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {students.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-8 text-center text-sm text-muted-foreground"
                >
                  Belum ada siswa di kelas {classroom.name}. Gunakan tombol
                  Tambah Siswa atau Scan Foto di atas.
                </TableCell>
              </TableRow>
            ) : (
              students.map((s, idx) => (
                <TableRow key={s.id} data-search={`${s.name} ${s.nis} ${s.email}`}>
                  <TableCell>
                    <Checkbox
                      aria-label={`Pilih ${s.name}`}
                      checked={selectedIds.has(s.id)}
                      onCheckedChange={(c) => toggleStudent(s.id, Boolean(c))}
                    />
                  </TableCell>
                  <TableCell className="font-mono text-xs font-semibold">
                    {String(idx + 1).padStart(2, "0")}
                  </TableCell>
                  <TableCell>
                    <div>
                      <p className="font-medium">{s.name}</p>
                      <p className="text-xs text-muted-foreground">{s.email}</p>
                    </div>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    <p>{s.nis}</p>
                    {s.nisn ? (
                      <p className="text-muted-foreground">{s.nisn}</p>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <StatusBadge value={s.accountStatus} />
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        asChild
                        variant="ghost"
                        size="icon"
                        title="Detail & Edit Siswa"
                      >
                        <Link href={`/admin/students/${s.id}`}>
                          <Eye className="h-4 w-4" />
                        </Link>
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive hover:text-destructive"
                        title="Keluarkan dari kelas"
                        onClick={() => setRemoveTarget(s)}
                      >
                        <UserMinus className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
          </SearchableBlock>

      <BulkActionBar
        count={selectedIds.size}
        total={students.length}
        onSelectAll={() => setSelectedIds(new Set(students.map((s) => s.id)))}
        onClear={() => setSelectedIds(new Set())}
      >
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isPending}
          onClick={() => setBulkMode("remove")}
        >
          <UserMinus className="mr-1.5 h-4 w-4" />
          Keluarkan dari kelas
        </Button>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          disabled={isPending}
          onClick={() => setBulkMode("delete")}
        >
          <Trash2 className="mr-1.5 h-4 w-4" />
          Hapus akun
        </Button>
      </BulkActionBar>

      <BulkDeleteDialog
        open={bulkMode !== null}
        onOpenChange={(o) => !o && setBulkMode(null)}
        count={selectedIds.size}
        loading={isPending}
        typeToConfirmFrom={bulkMode === "remove" ? Number.POSITIVE_INFINITY : 5}
        title={
          bulkMode === "remove"
            ? `Keluarkan ${selectedIds.size} siswa dari ${classroom.name}?`
            : `Hapus permanen ${selectedIds.size} akun siswa?`
        }
        description={
          bulkMode === "remove"
            ? "Akun siswa tetap ada dan bisa dimasukkan ke kelas lain kapan saja."
            : "Akun, nilai, pengumpulan tugas, dan riwayat kelas siswa terpilih akan dihapus dan tidak bisa dikembalikan."
        }
        confirmLabel={
          bulkMode === "remove"
            ? "Ya, Keluarkan dari Kelas"
            : `Ya, Hapus ${selectedIds.size} Akun`
        }
        onConfirm={executeBulk}
      />

      {/* Add Student Directly Into This Classroom */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tambah Siswa ke {classroom.name}</DialogTitle>
            <DialogDescription>
              Jurusan ({classroom.majorCode}) dan Tingkat ({classroom.gradeCode})
              otomatis mengikuti kelas ini.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setConfirmCreateOpen(true);
            }}
            className="space-y-3.5"
          >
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
                Buat Akun Siswa
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <StudentScanImportDialog
        open={scanOpen}
        onOpenChange={setScanOpen}
        classrooms={allClassrooms}
        fixedClassroomId={classroom.id}
        onImported={(created) => setCredentialBanner(created)}
      />

      {/* Confirm Create Student */}
      <ConfirmDialog
        open={confirmCreateOpen}
        onOpenChange={setConfirmCreateOpen}
        title="Apakah kamu yakin ingin membuat akun siswa ini?"
        description={`Siswa ${form.name} akan dibuatkan akun dengan password sementara unik dan langsung ditempatkan di kelas ${classroom.name}.`}
        confirmLabel="Ya, Buat Akun"
        destructive={false}
        loading={isPending}
        onConfirm={executeCreateStudent}
      />

      {/* Confirm Assign Existing Student */}
      <ConfirmDialog
        open={confirmAssignExistingOpen}
        onOpenChange={setConfirmAssignExistingOpen}
        title="Apakah kamu yakin ingin memasukkan siswa ini ke kelas?"
        description={`${chosenExisting?.name ?? "Siswa"} akan ditempatkan ke kelas ${classroom.name} (${classroom.majorCode} / Tingkat ${classroom.gradeCode}).`}
        confirmLabel="Ya, Masukkan ke Kelas"
        destructive={false}
        loading={isPending}
        onConfirm={executeAssignExisting}
      />

      {/* Confirm Remove from Classroom */}
      <ConfirmDialog
        open={Boolean(removeTarget)}
        onOpenChange={(o) => !o && setRemoveTarget(null)}
        title="Apakah kamu yakin ingin mengeluarkan siswa ini dari kelas?"
        description={`${removeTarget?.name} akan dikeluarkan dari kelas ${classroom.name} (akun siswa tidak dihapus dan dapat dimasukkan ke kelas lain kapan saja).`}
        confirmLabel="Ya, Keluarkan dari Kelas"
        loading={isPending}
        onConfirm={() => {
          if (!removeTarget) return;
          startTransition(async () => {
            const res = await assignStudentClassroomAction({
              studentId: removeTarget.id,
              classroomId: null,
            });
            setRemoveTarget(null);
            if (!res.success) {
              toast.error(res.error ?? "Gagal mengeluarkan siswa");
              return;
            }
            toast.success("Siswa dikeluarkan dari kelas");
          });
        }}
      />
    </div>
  );
}
