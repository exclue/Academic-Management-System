"use client";

import { useMemo, useState, useTransition } from "react";
import {
  BookOpen,
  CheckSquare,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  assignHomeroomClassroomAction,
  assignTeacherMultiClassAction,
  removeHomeroomClassroomAction,
  removeTeacherAssignmentAction,
} from "@/services/admin-actions";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { HomeroomBadge } from "@/components/shared/homeroom-badge";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface AssignmentItem {
  id: string;
  subjectId: string;
  subjectName: string;
  classroomId: string;
  classroomName: string;
  academicYearId: string;
  academicYearName: string;
}

interface HomeroomClassItem {
  id: string;
  name: string;
  academicYearName: string;
}

interface ClassroomOption {
  id: string;
  name: string;
  majorCode: string;
  homeroomTeacherId: string | null;
  homeroomTeacherName: string | null;
}

export function TeacherAssignmentManager({
  teacherId,
  academicYearId,
  homeroomClasses,
  assignments,
  subjects,
  classrooms,
}: {
  teacherId: string;
  academicYearId: string;
  homeroomClasses: HomeroomClassItem[];
  assignments: AssignmentItem[];
  subjects: { id: string; name: string; code: string }[];
  classrooms: ClassroomOption[];
}) {
  const [isPending, startTransition] = useTransition();
  const [subjectId, setSubjectId] = useState(subjects[0]?.id ?? "");
  const [selectedClassroomIds, setSelectedClassroomIds] = useState<string[]>(
    []
  );

  // Semua kelas ditampilkan: kosong (bisa dipilih), milik guru ini, atau terkunci wali lain
  const homeroomOptions = useMemo(() => {
    const rank = (c: ClassroomOption) =>
      c.homeroomTeacherId === null ? 0 : c.homeroomTeacherId === teacherId ? 1 : 2;
    return [...classrooms].sort(
      (a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, "id")
    );
  }, [classrooms, teacherId]);
  const availableHomeroomCandidates = useMemo(
    () => classrooms.filter((c) => c.homeroomTeacherId === null),
    [classrooms]
  );
  const lockedCount = classrooms.filter(
    (c) => c.homeroomTeacherId !== null && c.homeroomTeacherId !== teacherId
  ).length;
  const alreadyHasHomeroom = homeroomClasses.length >= 1;
  const [homeroomClassroomId, setHomeroomClassroomId] = useState<string>("");
  const selectedHomeroomClass = classrooms.find(
    (c) => c.id === homeroomClassroomId
  );
  const [confirmAssignHomeroomOpen, setConfirmAssignHomeroomOpen] =
    useState(false);
  const [confirmRemoveHomeroom, setConfirmRemoveHomeroom] =
    useState<HomeroomClassItem | null>(null);
  const [confirmRemoveAssignment, setConfirmRemoveAssignment] =
    useState<AssignmentItem | null>(null);

  const assignedClassroomIdsForSubject = useMemo(() => {
    return new Set(
      assignments
        .filter(
          (a) =>
            a.subjectId === subjectId &&
            (!academicYearId || a.academicYearId === academicYearId)
        )
        .map((a) => a.classroomId)
    );
  }, [assignments, subjectId, academicYearId]);

  const unassignedClassroomsForSubject = useMemo(
    () =>
      classrooms.filter((c) => !assignedClassroomIdsForSubject.has(c.id)),
    [classrooms, assignedClassroomIdsForSubject]
  );

  function handleSubjectChange(nextSubjectId: string) {
    setSubjectId(nextSubjectId);
    setSelectedClassroomIds([]);
  }

  function toggleClassroom(classroomId: string, checked: boolean) {
    setSelectedClassroomIds((prev) => {
      if (checked) {
        return prev.includes(classroomId) ? prev : [...prev, classroomId];
      }
      return prev.filter((id) => id !== classroomId);
    });
  }

  function handleSelectAllUnassigned() {
    setSelectedClassroomIds(unassignedClassroomsForSubject.map((c) => c.id));
  }

  function handleAssignMultiClass() {
    if (!subjectId || selectedClassroomIds.length === 0 || !academicYearId) {
      toast.error("Pilih mata pelajaran, minimal satu kelas, dan tahun ajaran aktif.");
      return;
    }
    startTransition(async () => {
      const res = await assignTeacherMultiClassAction({
        teacherId,
        subjectId,
        classroomIds: selectedClassroomIds,
        academicYearId,
      });
      if (!res.success) {
        toast.error(res.error ?? "Gagal menetapkan pengajaran");
        return;
      }
      toast.success(
        `${res.data?.createdCount ?? selectedClassroomIds.length} penugasan kelas berhasil ditambahkan`
      );
      setSelectedClassroomIds([]);
    });
  }

  function handleAssignHomeroom() {
    if (!homeroomClassroomId) {
      toast.error("Pilih kelas untuk ditetapkan sebagai Wali Kelas.");
      return;
    }
    startTransition(async () => {
      const res = await assignHomeroomClassroomAction({
        teacherId,
        classroomId: homeroomClassroomId,
      });
      if (!res.success) {
        toast.error(res.error ?? "Gagal menetapkan Wali Kelas");
        return;
      }
      toast.success("Wali Kelas berhasil ditetapkan");
      setHomeroomClassroomId("");
    });
  }

  return (
    <div className="space-y-6">
      {/* Wali Kelas (Homeroom Teacher) Section */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <CardTitle>Penugasan Wali Kelas</CardTitle>
          </div>
          <CardDescription className="text-sm">
            Satu guru maksimal satu kelas. Kelas yang sudah punya Wali Kelas
            terkunci dan tidak bisa diambil guru lain. Lepas wali sebelumnya
            dulu jika ingin menggantinya.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Status saat ini: selalu jelas terbaca */}
          {homeroomClasses.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-4 text-sm text-foreground/80">
              Guru ini belum menjadi Wali Kelas di kelas mana pun.
            </div>
          ) : (
            homeroomClasses.map((hc) => (
              <div
                key={hc.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-primary/60 bg-primary/5 p-4"
              >
                <div className="space-y-1.5">
                  <HomeroomBadge classroomName={hc.name} size="lg" />
                  <p className="text-sm text-foreground/80">
                    Tahun ajaran {hc.academicYearName}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="border-destructive/50 text-destructive hover:text-destructive"
                  disabled={isPending}
                  onClick={() => setConfirmRemoveHomeroom(hc)}
                >
                  <Trash2 className="mr-1.5 h-4 w-4" />
                  Lepas Wali Kelas
                </Button>
              </div>
            ))
          )}

          {/* Pilih kelas */}
          <div className="space-y-2">
            <p className="text-sm font-medium">
              {alreadyHasHomeroom ? "Pindahkan ke kelas lain" : "Pilih kelas"}
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Select
                value={homeroomClassroomId}
                onValueChange={setHomeroomClassroomId}
              >
                <SelectTrigger className="h-10 w-full sm:max-w-md">
                  <SelectValue>
                    {(value: string | null) => {
                      const chosen = classrooms.find((c) => c.id === value);
                      if (chosen) return `${chosen.name} · ${chosen.majorCode}`;
                      return (
                        <span className="text-muted-foreground">
                          {availableHomeroomCandidates.length === 0
                            ? "Semua kelas sudah punya Wali Kelas"
                            : "Pilih kelas yang masih kosong"}
                        </span>
                      );
                    }}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {homeroomOptions.map((c) => {
                    const own = c.homeroomTeacherId === teacherId;
                    const taken = c.homeroomTeacherId !== null && !own;
                    return (
                      <SelectItem
                        key={c.id}
                        value={c.id}
                        disabled={own || taken}
                      >
                        <span className="flex items-center gap-2">
                          <span className="font-medium">
                            {c.name}
                            <span className="ml-1 text-muted-foreground">
                              · {c.majorCode}
                            </span>
                          </span>
                          {own ? (
                            <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">
                              Kelas wali Anda
                            </span>
                          ) : taken ? (
                            <span className="flex items-center gap-1 text-xs font-medium text-destructive">
                              <Lock className="h-3 w-3" />
                              Wali: {c.homeroomTeacherName ?? "guru lain"}
                            </span>
                          ) : (
                            <span className="text-xs text-emerald-600">
                              Kosong
                            </span>
                          )}
                        </span>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>

              <Button
                className="h-10"
                onClick={() => setConfirmAssignHomeroomOpen(true)}
                disabled={isPending || !homeroomClassroomId}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                {alreadyHasHomeroom ? "Pindahkan Wali Kelas" : "Tetapkan Wali Kelas"}
              </Button>
            </div>
          </div>

          {/* Peta status semua kelas */}
          <div className="space-y-2">
            <p className="text-sm font-medium">
              Status Wali Kelas semua kelas
              {lockedCount > 0 ? (
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  {lockedCount} terkunci wali lain
                </span>
              ) : null}
            </p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {homeroomOptions.map((c) => {
                const own = c.homeroomTeacherId === teacherId;
                const taken = c.homeroomTeacherId !== null && !own;
                return (
                  <div
                    key={c.id}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm",
                      own && "border-primary bg-primary/10",
                      taken && "border-border bg-muted/40",
                      !own && !taken && "border-dashed border-border"
                    )}
                  >
                    <span className="font-medium">{c.name}</span>
                    {own ? (
                      <span className="text-xs font-semibold text-primary">
                        Wali: guru ini
                      </span>
                    ) : taken ? (
                      <span className="flex items-center gap-1 truncate text-xs font-medium text-foreground/80">
                        <Lock className="h-3 w-3 shrink-0" />
                        <span className="truncate">
                          {c.homeroomTeacherName ?? "Guru lain"}
                        </span>
                      </span>
                    ) : (
                      <span className="text-xs text-emerald-600">Kosong</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Guru Mata Pelajaran & Multi-Kelas Section */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-primary" />
            <CardTitle>Penugasan Mata Pelajaran &amp; Multi-Kelas</CardTitle>
          </div>
          <CardDescription>
            Pilih satu mata pelajaran lalu centang beberapa kelas sekaligus yang
            akan diajar oleh guru ini.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <Select value={subjectId} onValueChange={handleSubjectChange}>
                  <SelectTrigger className="w-[280px] bg-background">
                    <SelectValue placeholder="Pilih Mata Pelajaran" />
                  </SelectTrigger>
                  <SelectContent>
                    {subjects.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={unassignedClassroomsForSubject.length === 0}
                  onClick={handleSelectAllUnassigned}
                >
                  <CheckSquare className="mr-1.5 h-3.5 w-3.5" />
                  Pilih Semua Kelas ({unassignedClassroomsForSubject.length})
                </Button>

                {selectedClassroomIds.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedClassroomIds([])}
                  >
                    Bersihkan
                  </Button>
                )}
              </div>

              <Button
                onClick={handleAssignMultiClass}
                disabled={isPending || selectedClassroomIds.length === 0}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Tetapkan ({selectedClassroomIds.length} Kelas)
              </Button>
            </div>

            {classrooms.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Belum ada kelas aktif di tahun ajaran ini.
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {classrooms.map((c) => {
                  const alreadyAssigned = assignedClassroomIdsForSubject.has(
                    c.id
                  );
                  const isChecked =
                    alreadyAssigned || selectedClassroomIds.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${
                        alreadyAssigned
                          ? "cursor-not-allowed border-border/60 bg-muted/40 text-muted-foreground"
                          : isChecked
                            ? "cursor-pointer border-primary/50 bg-primary/5"
                            : "cursor-pointer border-border bg-background hover:bg-muted/30"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Checkbox
                          checked={isChecked}
                          disabled={alreadyAssigned || isPending}
                          onCheckedChange={(checked) =>
                            toggleClassroom(c.id, Boolean(checked))
                          }
                        />
                        <span className="font-medium">{c.name}</span>
                      </span>
                      {alreadyAssigned && (
                        <span className="text-[11px] text-muted-foreground">
                          Sudah ditugaskan
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="divide-y divide-border rounded-lg border border-border">
            {assignments.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">
                Belum ada penugasan mengajar untuk guru ini.
              </p>
            ) : (
              assignments.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between px-4 py-3 text-sm"
                >
                  <div>
                    <span className="font-medium">{a.subjectName}</span>
                    <span className="text-muted-foreground">
                      {" "}
                      &middot; {a.classroomName} (TA {a.academicYearName})
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive"
                    disabled={isPending}
                    onClick={() => setConfirmRemoveAssignment(a)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmAssignHomeroomOpen}
        onOpenChange={setConfirmAssignHomeroomOpen}
        title={
          alreadyHasHomeroom
            ? `Pindahkan Wali Kelas ke ${selectedHomeroomClass?.name ?? "kelas ini"}?`
            : `Tetapkan sebagai Wali Kelas ${selectedHomeroomClass?.name ?? ""}?`
        }
        description={
          alreadyHasHomeroom
            ? `Guru ini akan dilepas dari ${homeroomClasses[0]?.name ?? "kelas lama"} dan menjadi Wali Kelas ${selectedHomeroomClass?.name ?? "kelas baru"}. Kelas yang sudah punya wali lain tidak akan ditimpa.`
            : "Penugasan ini tidak akan menimpa kelas yang sudah punya Wali Kelas lain."
        }
        confirmLabel={alreadyHasHomeroom ? "Ya, Pindahkan" : "Ya, Tetapkan Wali Kelas"}
        destructive={false}
        loading={isPending}
        onConfirm={() => {
          setConfirmAssignHomeroomOpen(false);
          handleAssignHomeroom();
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmRemoveHomeroom)}
        onOpenChange={(o) => !o && setConfirmRemoveHomeroom(null)}
        title={`Apakah kamu yakin ingin melepas Wali Kelas ${confirmRemoveHomeroom?.name ?? ""}?`}
        description="Guru ini tidak akan lagi tercatat sebagai Wali Kelas pada kelas tersebut."
        confirmLabel="Ya, Lepas Wali Kelas"
        loading={isPending}
        onConfirm={() => {
          if (!confirmRemoveHomeroom) return;
          startTransition(async () => {
            const res = await removeHomeroomClassroomAction({
              teacherId,
              classroomId: confirmRemoveHomeroom.id,
            });
            setConfirmRemoveHomeroom(null);
            if (!res.success) {
              toast.error(res.error ?? "Gagal melepas Wali Kelas");
              return;
            }
            toast.success("Penugasan Wali Kelas dilepas");
          });
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmRemoveAssignment)}
        onOpenChange={(o) => !o && setConfirmRemoveAssignment(null)}
        title="Apakah kamu yakin ingin menghapus penugasan mengajar ini?"
        description={`${confirmRemoveAssignment?.subjectName} (${confirmRemoveAssignment?.classroomName}) akan dilepas dari guru ini.`}
        confirmLabel="Ya, Hapus Penugasan"
        loading={isPending}
        onConfirm={() => {
          if (!confirmRemoveAssignment) return;
          startTransition(async () => {
            await removeTeacherAssignmentAction(confirmRemoveAssignment.id);
            setConfirmRemoveAssignment(null);
            toast.success("Penugasan dihapus");
          });
        }}
      />
    </div>
  );
}
