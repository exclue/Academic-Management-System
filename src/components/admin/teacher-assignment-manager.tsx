"use client";

import { useMemo, useState, useTransition } from "react";
import { BookOpen, CheckSquare, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  assignHomeroomClassroomAction,
  assignTeacherMultiClassAction,
  removeHomeroomClassroomAction,
  removeTeacherAssignmentAction,
} from "@/services/admin-actions";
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

  const availableHomeroomCandidates = useMemo(
    () => classrooms.filter((c) => c.homeroomTeacherId === null),
    [classrooms]
  );
  const alreadyHasHomeroom = homeroomClasses.length >= 1;
  const [homeroomClassroomId, setHomeroomClassroomId] = useState<string>("");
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
          <CardDescription>
            Setiap guru hanya dapat menjadi Wali Kelas untuk maksimal 1 kelas.
            Anda dapat mengubah atau melepas kelas binaan guru ini jika terjadi
            kesalahan input, namun kelas yang sudah memiliki Wali Kelas lain
            tidak dapat ditimpa.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Select
              value={homeroomClassroomId}
              onValueChange={setHomeroomClassroomId}
            >
              <SelectTrigger className="w-[320px]">
                <SelectValue
                  placeholder={
                    alreadyHasHomeroom
                      ? "Ganti ke kelas lain (tanpa Wali Kelas)"
                      : "Pilih kelas tanpa Wali Kelas"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {availableHomeroomCandidates.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name} (Belum ada wali kelas)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button
              onClick={() => {
                if (!homeroomClassroomId) {
                  toast.error("Pilih kelas terlebih dahulu.");
                  return;
                }
                setConfirmAssignHomeroomOpen(true);
              }}
              disabled={isPending || availableHomeroomCandidates.length === 0}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              {alreadyHasHomeroom ? "Ubah Kelas Wali" : "Tetapkan Wali Kelas"}
            </Button>
          </div>

          <div className="divide-y divide-border rounded-lg border border-border">
            {homeroomClasses.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">
                Guru ini belum ditetapkan sebagai Wali Kelas untuk kelas mana pun.
              </p>
            ) : (
              homeroomClasses.map((hc) => (
                <div
                  key={hc.id}
                  className="flex items-center justify-between px-4 py-3 text-sm"
                >
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">Wali Kelas</Badge>
                    <span className="font-medium">{hc.name}</span>
                    <span className="text-muted-foreground">
                      (TA {hc.academicYearName})
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive"
                    disabled={isPending}
                    title="Lepas Wali Kelas"
                    onClick={() => setConfirmRemoveHomeroom(hc)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))
            )}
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
            ? "Apakah kamu yakin ingin mengubah kelas Wali Kelas guru ini?"
            : "Apakah kamu yakin ingin menetapkan guru ini sebagai Wali Kelas?"
        }
        description="Penugasan Wali Kelas maksimal 1 kelas per guru dan tidak akan menimpa kelas milik wali kelas lain."
        confirmLabel={alreadyHasHomeroom ? "Ya, Ubah Kelas" : "Ya, Tetapkan Wali Kelas"}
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
