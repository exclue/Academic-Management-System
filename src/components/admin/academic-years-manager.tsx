"use client";

import { useMemo, useState, useTransition } from "react";
import { format } from "date-fns";
import { ArrowRight, CheckCircle2, Plus } from "lucide-react";
import { toast } from "sonner";
import {
  applyPromotionBatchAction,
  createAcademicYearAction,
  setActiveSemesterAction,
} from "@/services/admin-actions";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ClassHistoryStatus } from "@/generated/prisma/client";

interface AcademicYearRow {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  promotionApplied: boolean;
  semesters: { id: string; name: string; number: number; isCurrent: boolean }[];
}

interface PromotionCandidate {
  studentId: string;
  name: string;
  nis: string;
  currentGradeCode: string;
  currentMajorId: string;
  currentMajorCode: string;
  currentClassroomId: string | null;
  currentClassroomName: string | null;
}

interface AcademicYearsManagerProps {
  years: AcademicYearRow[];
  activeStudents: PromotionCandidate[];
  gradeLevels: { id: string; code: string; order: number }[];
  majors: { id: string; code: string }[];
  allClassrooms: {
    id: string;
    name: string;
    academicYearId: string;
    gradeLevelId: string;
    majorId: string;
  }[];
}

export function AcademicYearsManager({
  years,
  activeStudents,
  gradeLevels,
  majors,
  allClassrooms,
}: AcademicYearsManagerProps) {
  const [isPending, startTransition] = useTransition();
  const [newYear, setNewYear] = useState({
    name: "2026/2027",
    startDate: "2026-07-13",
    endDate: "2027-06-19",
    setAsCurrent: false,
  });

  const [targetYearId, setTargetYearId] = useState<string>(
    years.find((y) => !y.isCurrent && !y.promotionApplied)?.id ??
      years[0]?.id ??
      ""
  );
  const [confirmSemester, setConfirmSemester] = useState<{
    id: string;
    name: string;
    yearName: string;
  } | null>(null);
  const [confirmPromotionOpen, setConfirmPromotionOpen] = useState(false);

  // Build default promotion decisions (X -> XI, XI -> XII, XII -> GRADUATED)
  const gradeByCode = useMemo(
    () => new Map(gradeLevels.map((g) => [g.code, g])),
    [gradeLevels]
  );

  const [overrides, setOverrides] = useState<
    Record<
      string,
      {
        action: ClassHistoryStatus;
        targetGradeLevelId: string;
        targetMajorId: string;
        targetClassroomId: string | null;
        notes?: string;
      }
    >
  >({});

  const computedPlan = useMemo(() => {
    return activeStudents.map((s) => {
      if (overrides[s.studentId]) {
        return { student: s, ...overrides[s.studentId]! };
      }
      const nextCode =
        s.currentGradeCode === "X"
          ? "XI"
          : s.currentGradeCode === "XI"
            ? "XII"
            : "XII";
      const nextGradeId =
        gradeByCode.get(nextCode)?.id ?? gradeByCode.get(s.currentGradeCode)?.id ?? "";
      const defaultAction: ClassHistoryStatus =
        s.currentGradeCode === "XII" ? "GRADUATED" : "PROMOTED";
      const suggestedClassroom =
        defaultAction === "GRADUATED"
          ? null
          : allClassrooms.find(
              (c) =>
                c.academicYearId === targetYearId &&
                c.gradeLevelId === nextGradeId &&
                c.majorId === s.currentMajorId
            )?.id ?? null;

      return {
        student: s,
        action: defaultAction,
        targetGradeLevelId: nextGradeId,
        targetMajorId: s.currentMajorId,
        targetClassroomId: suggestedClassroom,
        notes: "",
      };
    });
  }, [activeStudents, overrides, gradeByCode, allClassrooms, targetYearId]);

  function handleCreateYear(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createAcademicYearAction(newYear);
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Gagal membuat tahun ajaran");
        return;
      }
      setTargetYearId(res.data.id);
      toast.success("Tahun ajaran dan semester Ganjil/Genap dibuat");
    });
  }

  function handleApplyPromotion() {
    if (!targetYearId) {
      toast.error("Pilih tahun ajaran tujuan promosi.");
      return;
    }
    startTransition(async () => {
      const res = await applyPromotionBatchAction({
        targetAcademicYearId: targetYearId,
        decisions: computedPlan.map((p) => ({
          studentId: p.student.studentId,
          action: p.action,
          targetGradeLevelId: p.targetGradeLevelId,
          targetMajorId: p.targetMajorId,
          targetClassroomId: p.targetClassroomId,
          notes: p.notes,
        })),
      });
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Gagal memproses kenaikan kelas");
        return;
      }
      toast.success(
        `Kenaikan kelas diterapkan untuk ${res.data.processed} siswa. Riwayat tahun sebelumnya tetap terjaga.`
      );
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Tahun Ajaran &amp; Kenaikan Kelas
        </h1>
        <p className="text-sm text-muted-foreground">
          Kelola tahun ajaran, semester aktif, dan proses kenaikan kelas
          terstruktur tanpa menghapus riwayat kelas maupun nilai lama.
        </p>
      </div>

      {/* Academic Years & Semesters */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Buat Tahun Ajaran Baru</CardTitle>
            <CardDescription>
              Otomatis membuat Semester 1 (Ganjil) dan Semester 2 (Genap).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateYear} className="space-y-3">
              <div className="space-y-1">
                <Label>Nama Tahun Ajaran</Label>
                <Input
                  value={newYear.name}
                  onChange={(e) =>
                    setNewYear({ ...newYear, name: e.target.value })
                  }
                  placeholder="2026/2027"
                  required
                />
              </div>
              <div className="grid gap-3 grid-cols-2">
                <div className="space-y-1">
                  <Label>Mulai</Label>
                  <Input
                    type="date"
                    value={newYear.startDate}
                    onChange={(e) =>
                      setNewYear({ ...newYear, startDate: e.target.value })
                    }
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Berakhir</Label>
                  <Input
                    type="date"
                    value={newYear.endDate}
                    onChange={(e) =>
                      setNewYear({ ...newYear, endDate: e.target.value })
                    }
                    required
                  />
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={isPending}>
                <Plus className="mr-1.5 h-4 w-4" />
                Buat Tahun Ajaran
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">
              Daftar Tahun Ajaran &amp; Semester
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {years.map((y) => (
              <div
                key={y.id}
                className="flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{y.name}</span>
                    {y.isCurrent ? (
                      <Badge>Aktif</Badge>
                    ) : null}
                    {y.promotionApplied ? (
                      <Badge variant="secondary">Promosi Diterapkan</Badge>
                    ) : null}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {format(new Date(y.startDate), "dd MMM yyyy")} –{" "}
                    {format(new Date(y.endDate), "dd MMM yyyy")}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {y.semesters.map((sem) => (
                    <Button
                      key={sem.id}
                      size="sm"
                      variant={sem.isCurrent ? "default" : "outline"}
                      disabled={isPending || sem.isCurrent}
                      onClick={() =>
                        setConfirmSemester({
                          id: sem.id,
                          name: sem.name,
                          yearName: y.name,
                        })
                      }
                    >
                      {sem.isCurrent ? (
                        <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                      ) : null}
                      Semester {sem.name}
                    </Button>
                  ))}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Promotion Wizard */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">
              Pratinjau &amp; Penerapan Kenaikan Kelas
            </CardTitle>
            <CardDescription>
              X &rarr; XI, XI &rarr; XII, XII &rarr; Lulus (Alumni). Sesuaikan
              pengecualian siswa (tinggal kelas, pindah jurusan/kelas, pindah
              sekolah) sebelum menerapkan.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Select value={targetYearId} onValueChange={setTargetYearId}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="TA Tujuan" />
              </SelectTrigger>
              <SelectContent>
                {years.map((y) => (
                  <SelectItem key={y.id} value={y.id}>
                    TA {y.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              disabled={isPending || computedPlan.length === 0}
              onClick={() => setConfirmPromotionOpen(true)}
            >
              Terapkan Promosi
              <ArrowRight className="ml-1.5 h-4 w-4" />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {computedPlan.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Tidak ada siswa aktif untuk dipromosikan.
            </p>
          ) : (
            <div className="divide-y divide-border rounded-lg border border-border">
              {computedPlan.map((item) => {
                const targetClassrooms = allClassrooms.filter(
                  (c) =>
                    c.academicYearId === targetYearId &&
                    c.gradeLevelId === item.targetGradeLevelId &&
                    c.majorId === item.targetMajorId
                );

                return (
                  <div
                    key={item.student.studentId}
                    className="grid gap-3 p-3.5 sm:grid-cols-5 items-center text-sm"
                  >
                    <div className="sm:col-span-2">
                      <p className="font-medium">{item.student.name}</p>
                      <p className="text-xs text-muted-foreground">
                        NIS {item.student.nis} &middot; Saat ini:{" "}
                        {item.student.currentClassroomName ??
                          `${item.student.currentGradeCode} ${item.student.currentMajorCode}`}
                      </p>
                    </div>

                    <Select
                      value={item.action}
                      onValueChange={(val) => {
                        const action = val as ClassHistoryStatus;
                        const retainedGradeId =
                          gradeByCode.get(item.student.currentGradeCode)?.id ??
                          item.targetGradeLevelId;
                        setOverrides((prev) => ({
                          ...prev,
                          [item.student.studentId]: {
                            action,
                            targetGradeLevelId:
                              action === "RETAINED"
                                ? retainedGradeId
                                : item.targetGradeLevelId,
                            targetMajorId: item.targetMajorId,
                            targetClassroomId:
                              action === "GRADUATED" ||
                              action === "TRANSFERRED_OUT"
                                ? null
                                : item.targetClassroomId,
                          },
                        }));
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="PROMOTED">Naik Kelas</SelectItem>
                        <SelectItem value="RETAINED">
                          Tidak Naik Kelas
                        </SelectItem>
                        <SelectItem value="TRANSFERRED_MAJOR">
                          Pindah Jurusan
                        </SelectItem>
                        <SelectItem value="TRANSFERRED_CLASS">
                          Pindah Kelas
                        </SelectItem>
                        <SelectItem value="GRADUATED">
                          Lulus (Alumni)
                        </SelectItem>
                        <SelectItem value="TRANSFERRED_OUT">
                          Pindah Sekolah
                        </SelectItem>
                      </SelectContent>
                    </Select>

                    <Select
                      value={item.targetMajorId}
                      disabled={
                        item.action === "GRADUATED" ||
                        item.action === "TRANSFERRED_OUT"
                      }
                      onValueChange={(val) =>
                        setOverrides((prev) => ({
                          ...prev,
                          [item.student.studentId]: {
                            action: item.action,
                            targetGradeLevelId: item.targetGradeLevelId,
                            targetMajorId: val,
                            targetClassroomId: null,
                          },
                        }))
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

                    <Select
                      value={item.targetClassroomId ?? "NONE"}
                      disabled={
                        item.action === "GRADUATED" ||
                        item.action === "TRANSFERRED_OUT"
                      }
                      onValueChange={(val) =>
                        setOverrides((prev) => ({
                          ...prev,
                          [item.student.studentId]: {
                            action: item.action,
                            targetGradeLevelId: item.targetGradeLevelId,
                            targetMajorId: item.targetMajorId,
                            targetClassroomId: val === "NONE" ? null : val,
                          },
                        }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Pilih kelas tujuan" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE">
                          {item.action === "GRADUATED"
                            ? "Arsip Alumni"
                            : "Belum ditempatkan"}
                        </SelectItem>
                        {targetClassrooms.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(confirmSemester)}
        onOpenChange={(o) => !o && setConfirmSemester(null)}
        title={`Apakah kamu yakin ingin mengaktifkan Semester ${confirmSemester?.name ?? ""} (${confirmSemester?.yearName ?? ""})?`}
        description="Tahun ajaran dan semester aktif sistem akan beralih ke pilihan ini."
        confirmLabel="Ya, Aktifkan Semester"
        destructive={false}
        loading={isPending}
        onConfirm={() => {
          if (!confirmSemester) return;
          startTransition(async () => {
            await setActiveSemesterAction(confirmSemester.id);
            toast.success(
              `Semester ${confirmSemester.name} (${confirmSemester.yearName}) diaktifkan`
            );
            setConfirmSemester(null);
          });
        }}
      />

      <ConfirmDialog
        open={confirmPromotionOpen}
        onOpenChange={setConfirmPromotionOpen}
        title="Apakah kamu yakin ingin menerapkan kenaikan kelas massal ini?"
        description={`Promosi akan dijalankan untuk ${computedPlan.length} siswa aktif ke tahun ajaran tujuan.`}
        confirmLabel="Ya, Terapkan Promosi"
        loading={isPending}
        onConfirm={() => {
          setConfirmPromotionOpen(false);
          handleApplyPromotion();
        }}
      />
    </div>
  );
}
