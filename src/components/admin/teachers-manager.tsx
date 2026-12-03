"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  Check,
  Eye,
  KeyRound,
  Trash2,
  UserCheck,
  UserX,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  bulkDeleteUsersAction,
  resetUserTempPasswordAction,
  reviewTeacherRegistrationAction,
  softDeleteUserAction,
  toggleUserAccountStatusAction,
} from "@/services/admin-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import {
  BulkActionBar,
  BulkDeleteDialog,
} from "@/components/shared/bulk-action-bar";
import { Checkbox } from "@/components/ui/checkbox";
import { HomeroomBadge } from "@/components/shared/homeroom-badge";
import { SearchableBlock } from "@/components/shared/searchable-block";

export interface TeacherRegistrationRow {
  id: string;
  userId: string;
  name: string;
  email: string;
  nipOrNuptk: string | null;
  requestedSubjects: string;
  lastEducation: string;
  status: string;
  rejectionReason: string | null;
  createdAt: string;
}

export interface ActiveTeacherRow {
  id: string;
  userId: string;
  name: string;
  email: string;
  nip: string | null;
  specialtySubjects: string | null;
  accountStatus: string;
  assignmentsCount: number;
  homeroomClasses: Array<{ id: string; name: string }>;
}

export function TeachersManager({
  registrations,
  teachers,
}: {
  registrations: TeacherRegistrationRow[];
  teachers: ActiveTeacherRow[];
}) {
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<string>(() =>
    registrations.some((r) => r.status === "PENDING") ? "pending" : "active"
  );
  const [rejectTarget, setRejectTarget] =
    useState<TeacherRegistrationRow | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [approveTarget, setApproveTarget] =
    useState<TeacherRegistrationRow | null>(null);
  const [toggleTarget, setToggleTarget] = useState<ActiveTeacherRow | null>(
    null
  );
  const [deleteTarget, setDeleteTarget] = useState<ActiveTeacherRow | null>(
    null
  );
  const [resetTarget, setResetTarget] = useState<ActiveTeacherRow | null>(null);
  const [resetBanner, setResetBanner] = useState<{
    name: string;
    email: string;
    tempPassword: string;
  } | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const allSelected =
    teachers.length > 0 && teachers.every((t) => selectedIds.has(t.userId));

  function toggleTeacher(userId: string, on: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(userId);
      else next.delete(userId);
      return next;
    });
  }

  function executeBulkDelete() {
    startTransition(async () => {
      const res = await bulkDeleteUsersAction([...selectedIds]);
      setBulkDeleteOpen(false);
      if (!res.success) {
        toast.error(res.error ?? "Gagal menghapus akun guru");
        return;
      }
      setSelectedIds(new Set());
      toast.success(
        `${res.data?.deleted ?? 0} akun guru dihapus (nilai siswa tetap dipertahankan)${
          res.data?.skipped ? `, ${res.data.skipped} gagal dihapus` : ""
        }`
      );
    });
  }

  const pendingList = registrations.filter((r) => r.status === "PENDING");

  function handleApprove(reg: TeacherRegistrationRow) {
    startTransition(async () => {
      const res = await reviewTeacherRegistrationAction(reg.id, "APPROVED");
      if (!res.success) {
        toast.error(res.error ?? "Gagal menyetujui pendaftaran");
        return;
      }
      toast.success(`Akun guru ${reg.name} diaktifkan!`);
    });
  }

  function handleRejectSubmit() {
    if (!rejectTarget) return;
    startTransition(async () => {
      const res = await reviewTeacherRegistrationAction(
        rejectTarget.id,
        "REJECTED",
        rejectReason
      );
      if (!res.success) {
        toast.error(res.error ?? "Gagal menolak pendaftaran");
        return;
      }
      toast.success("Pendaftaran ditolak");
      setRejectTarget(null);
      setRejectReason("");
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Manajemen Guru</h1>
        <p className="text-sm text-muted-foreground">
          Tinjau pendaftaran mandiri guru (status Pending) dan tetapkan mata
          pelajaran serta kelas mengajar.
        </p>
      </div>

      {resetBanner ? (
        <div className="rounded-xl border border-primary/30 bg-accent/60 p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <p className="font-semibold text-foreground">
              Password Guru Berhasil Direset ({resetBanner.name})
            </p>
            <p className="text-muted-foreground font-mono mt-0.5">
              {resetBanner.email} &middot; Password baru:{" "}
              <span className="font-bold text-primary">
                {resetBanner.tempPassword}
              </span>
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setResetBanner(null)}
          >
            Tutup
          </Button>
        </div>
      ) : null}

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="pending">
            Pendaftaran ({pendingList.length})
          </TabsTrigger>
          <TabsTrigger value="active">
            Daftar Guru ({teachers.length})
          </TabsTrigger>
          <TabsTrigger value="history">
            Riwayat Pendaftaran ({registrations.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="mt-4">
          {pendingList.length === 0 ? (
            <EmptyState
              icon={UserCheck}
              title="Tidak ada pendaftaran pending"
              description="Pendaftaran mandiri guru baru akan muncul di sini untuk disetujui."
            />
          ) : (
            <div className="divide-y divide-border rounded-xl border border-border bg-card">
              {pendingList.map((reg) => (
                <div
                  key={reg.id}
                  className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{reg.name}</span>
                      <StatusBadge value={reg.status} />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {reg.email} &middot; {reg.lastEducation}
                      {reg.nipOrNuptk ? ` · NIP/NUPTK: ${reg.nipOrNuptk}` : ""}
                    </p>
                    <p className="text-sm">
                      <span className="text-muted-foreground">Mapel: </span>
                      {reg.requestedSubjects}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      disabled={isPending}
                      onClick={() => setApproveTarget(reg)}
                    >
                      <Check className="mr-1.5 h-4 w-4" />
                      Setujui
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => {
                        setRejectTarget(reg);
                        setRejectReason("");
                      }}
                    >
                      <X className="mr-1.5 h-4 w-4" />
                      Tolak
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="active" className="mt-4">
          <SearchableBlock placeholder="Cari nama, email, atau NIP guru...">
          <div className="rounded-xl border border-border bg-card overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <Checkbox
                      aria-label="Pilih semua guru"
                      checked={allSelected}
                      onCheckedChange={(c) =>
                        setSelectedIds(
                          c ? new Set(teachers.map((t) => t.userId)) : new Set()
                        )
                      }
                    />
                  </TableHead>
                  <TableHead>Nama Guru</TableHead>
                  <TableHead>NIP</TableHead>
                  <TableHead>Bidang Mapel</TableHead>
                  <TableHead>Penugasan</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {teachers.map((t) => (
                  <TableRow key={t.id} data-search={`${t.name} ${t.email} ${t.nip ?? ""}`}>
                    <TableCell>
                      <Checkbox
                        aria-label={`Pilih ${t.name}`}
                        checked={selectedIds.has(t.userId)}
                        onCheckedChange={(c) =>
                          toggleTeacher(t.userId, Boolean(c))
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <div>
                        <p className="font-medium">{t.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {t.email}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {t.nip ?? "—"}
                    </TableCell>
                    <TableCell className="text-sm">
                      {t.specialtySubjects ?? "—"}
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="flex flex-col gap-1">
                        <span className="font-mono">
                          {t.assignmentsCount} kelas/mapel
                        </span>
                        {t.homeroomClasses.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {t.homeroomClasses.map((hc) => (
                              <HomeroomBadge
                                key={hc.id}
                                classroomName={hc.name}
                                size="sm"
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <StatusBadge value={t.accountStatus} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          asChild
                          variant="ghost"
                          size="icon"
                          title="Tetapkan Kelas & Mapel"
                        >
                          <Link href={`/admin/teachers/${t.id}`}>
                            <Eye className="h-4 w-4" />
                          </Link>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Reset password ke Teacher123!"
                          onClick={() => setResetTarget(t)}
                        >
                          <KeyRound className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setToggleTarget(t)}
                          title={
                            t.accountStatus === "ACTIVE"
                              ? "Nonaktifkan"
                              : "Aktifkan"
                          }
                        >
                          {t.accountStatus === "ACTIVE" ? (
                            <UserX className="h-4 w-4 text-destructive" />
                          ) : (
                            <UserCheck className="h-4 w-4 text-primary" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive hover:text-destructive"
                          onClick={() => setDeleteTarget(t)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          </SearchableBlock>

          <BulkActionBar
            count={selectedIds.size}
            total={teachers.length}
            onSelectAll={() =>
              setSelectedIds(new Set(teachers.map((t) => t.userId)))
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
              Hapus {selectedIds.size} akun
            </Button>
          </BulkActionBar>
        </TabsContent>

        <TabsContent value="history" className="mt-4">
          <div className="divide-y divide-border rounded-xl border border-border bg-card">
            {registrations.map((reg) => (
              <div
                key={reg.id}
                className="flex flex-col gap-1 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-medium">
                    {reg.name} ({reg.email})
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {reg.requestedSubjects} &middot;{" "}
                    {format(new Date(reg.createdAt), "dd MMM yyyy")}
                    {reg.rejectionReason
                      ? ` · Alasan: ${reg.rejectionReason}`
                      : ""}
                  </p>
                </div>
                <StatusBadge value={reg.status} />
              </div>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      {/* Reject Reason Dialog */}
      <Dialog
        open={Boolean(rejectTarget)}
        onOpenChange={(o) => !o && setRejectTarget(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tolak Pendaftaran Guru</DialogTitle>
            <DialogDescription>
              Berikan alasan penolakan untuk {rejectTarget?.name}.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Contoh: Data NIP belum sesuai atau formasi mapel penuh"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectTarget(null)}>
              Batal
            </Button>
            <Button
              variant="destructive"
              disabled={isPending || !rejectReason.trim()}
              onClick={handleRejectSubmit}
            >
              Tolak Pendaftaran
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(approveTarget)}
        onOpenChange={(o) => !o && setApproveTarget(null)}
        title={`Apakah kamu yakin ingin menyetujui pendaftaran ${approveTarget?.name ?? ""}?`}
        description="Akun guru ini akan langsung diaktifkan dan dapat masuk ke Portal Pendidik."
        confirmLabel="Ya, Setujui & Aktifkan"
        destructive={false}
        loading={isPending}
        onConfirm={() => {
          if (!approveTarget) return;
          const target = approveTarget;
          setApproveTarget(null);
          handleApprove(target);
        }}
      />

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        onOpenChange={(o) => !o && setToggleTarget(null)}
        title={
          toggleTarget?.accountStatus === "ACTIVE"
            ? `Apakah kamu yakin ingin menonaktifkan akun guru ${toggleTarget?.name}?`
            : `Apakah kamu yakin ingin mengaktifkan akun guru ${toggleTarget?.name}?`
        }
        description="Status akses masuk guru ke sistem akan diubah."
        confirmLabel={
          toggleTarget?.accountStatus === "ACTIVE"
            ? "Ya, Nonaktifkan"
            : "Ya, Aktifkan"
        }
        destructive={toggleTarget?.accountStatus === "ACTIVE"}
        loading={isPending}
        onConfirm={() => {
          if (!toggleTarget) return;
          startTransition(async () => {
            await toggleUserAccountStatusAction(
              toggleTarget.userId,
              toggleTarget.accountStatus !== "ACTIVE"
            );
            toast.success("Status guru diperbarui");
            setToggleTarget(null);
          });
        }}
      />

      <ConfirmDialog
        open={Boolean(resetTarget)}
        onOpenChange={(o) => !o && setResetTarget(null)}
        title={`Apakah kamu yakin ingin mereset password guru ${resetTarget?.name ?? ""}?`}
        description="Password guru ini akan direset menjadi Teacher123! dan sesi login lama akan dihentikan."
        confirmLabel="Ya, Reset ke Teacher123!"
        loading={isPending}
        onConfirm={() => {
          if (!resetTarget) return;
          startTransition(async () => {
            const res = await resetUserTempPasswordAction(resetTarget.userId);
            if (!res.success || !res.data) {
              toast.error(res.error ?? "Gagal mereset password");
              setResetTarget(null);
              return;
            }
            setResetBanner({
              name: resetTarget.name,
              email: resetTarget.email,
              tempPassword: res.data.tempPassword,
            });
            setResetTarget(null);
            toast.success("Password guru direset menjadi Teacher123!");
          });
        }}
      />

      <BulkDeleteDialog
        open={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        count={selectedIds.size}
        loading={isPending}
        title={`Hapus permanen ${selectedIds.size} akun guru?`}
        description="Akun, tugas yang diberikan, jadwal, dan penugasan wali kelas guru terpilih akan dihapus permanen. Nilai yang sudah diberikan kepada siswa tetap dipertahankan."
        confirmLabel={`Ya, Hapus ${selectedIds.size} Akun`}
        onConfirm={executeBulkDelete}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={`Apakah kamu yakin ingin menghapus permanen akun guru ${deleteTarget?.name ?? ""}?`}
        description={`Seluruh data akun ${deleteTarget?.name}, tugas yang diberikan, jadwal, dan penugasan wali kelas akan dihapus permanen. Nilai yang sudah diberikan kepada siswa tetap dipertahankan.`}
        confirmLabel="Ya, Hapus Akun"
        loading={isPending}
        onConfirm={() => {
          if (!deleteTarget) return;
          startTransition(async () => {
            const res = await softDeleteUserAction(deleteTarget.userId);
            setDeleteTarget(null);
            if (!res.success) {
              toast.error(res.error ?? "Gagal menghapus akun guru");
              return;
            }
            toast.success("Akun guru dihapus (nilai siswa tetap dipertahankan)");
          });
        }}
      />
    </div>
  );
}
