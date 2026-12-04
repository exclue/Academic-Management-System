"use client";

import { useMemo, useState, useTransition } from "react";
import { format } from "date-fns";
import {
  AlertTriangle,
  ArrowRight,
  CalendarPlus,
  CheckCircle2,
  Clock,
  GraduationCap,
  Lock,
  RotateCcw,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import {
  recoverCurrentAcademicPeriodAction,
  setActiveSemesterAction,
  startNewAcademicYearAction,
} from "@/services/admin-actions";
import { validateAcademicYearTimeWindow } from "@/lib/academic-calendar";
import {
  buildRolloverPlan,
  type GradeInfo,
  type RolloverSourceClass,
} from "@/lib/year-rollover";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

interface AcademicYearRow {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  promotionApplied: boolean;
  semesters: {
    id: string;
    name: string;
    number: number;
    isCurrent: boolean;
    startDate: string;
    lockReason: string | null;
  }[];
}

export interface RolloverStudent {
  studentId: string;
  name: string;
  nis: string;
  classroomId: string;
  classroomName: string;
}

interface AcademicYearsManagerProps {
  realTimeInfo: {
    nowIso: string;
    academicYearName: string;
    semesterLabel: "Ganjil" | "Genap";
    canRecoverToRealTime: boolean;
  };
  years: AcademicYearRow[];
  grades: GradeInfo[];
  sourceClasses: RolloverSourceClass[];
  students: RolloverStudent[];
  suggested: { name: string; startDate: string; endDate: string };
}

export function AcademicYearsManager({
  realTimeInfo,
  years,
  grades,
  sourceClasses,
  students,
  suggested,
}: AcademicYearsManagerProps) {
  const [isPending, startTransition] = useTransition();
  const [form, setForm] = useState(suggested);
  const [included, setIncluded] = useState<Set<string>>(
    new Set(sourceClasses.map((c) => c.id))
  );
  const [opts, setOpts] = useState({
    carryTeaching: true,
    carryHomeroom: true,
    carrySchedules: true,
    createIntakeClasses: true,
  });
  const [retained, setRetained] = useState<Set<string>>(new Set());
  const [showRetained, setShowRetained] = useState(false);
  const [q, setQ] = useState("");
  const [confirmStart, setConfirmStart] = useState(false);
  const [confirmRecover, setConfirmRecover] = useState(false);
  const [confirmSemester, setConfirmSemester] = useState<{
    id: string;
    name: string;
    yearName: string;
  } | null>(null);

  const plan = useMemo(
    () => buildRolloverPlan(sourceClasses, grades),
    [sourceClasses, grades]
  );

  const summary = useMemo(() => {
    let promoted = 0;
    let graduated = 0;
    let stay = 0;
    let intake = 0;
    const firstOrder = Math.min(...grades.map((g) => g.order));
    for (const row of plan) {
      if (!included.has(row.classroomId)) continue;
      const src = sourceClasses.find((c) => c.id === row.classroomId)!;
      const stayHere = students.filter(
        (s) => s.classroomId === row.classroomId && retained.has(s.studentId)
      ).length;
      stay += stayHere;
      const moving = row.students - stayHere;
      if (row.toName) promoted += moving;
      else graduated += moving;
      const g = grades.find((x) => x.id === src.gradeLevelId);
      if (opts.createIntakeClasses && g && g.order === firstOrder) intake++;
    }
    return { promoted, graduated, stay, intake };
  }, [plan, included, retained, students, sourceClasses, grades, opts]);

  const candidates = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return students
      .filter((s) => included.has(s.classroomId))
      .filter(
        (s) =>
          !needle ||
          s.name.toLowerCase().includes(needle) ||
          s.nis.includes(needle) ||
          s.classroomName.toLowerCase().includes(needle)
      );
  }, [students, included, q]);

  function toggle<T>(set: Set<T>, value: T, on: boolean): Set<T> {
    const next = new Set(set);
    if (on) next.add(value);
    else next.delete(value);
    return next;
  }

  function handleStart() {
    startTransition(async () => {
      const res = await startNewAcademicYearAction({
        name: form.name,
        startDate: form.startDate,
        endDate: form.endDate,
        classroomIds: [...included],
        retainedStudentIds: [...retained].filter((id) =>
          students.some(
            (s) => s.studentId === id && included.has(s.classroomId)
          )
        ),
        ...opts,
      });
      setConfirmStart(false);
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Gagal memulai tahun ajaran baru");
        return;
      }
      toast.success(
        `Tahun ajaran ${form.name} dimulai: ${res.data.promoted} naik kelas, ${res.data.graduated} lulus, ${res.data.retained} tinggal kelas, ${res.data.classesCreated} kelas baru.`
      );
      setRetained(new Set());
    });
  }

  const timeWindow = useMemo(() => {
    if (!form.name.trim() || !form.startDate || !form.endDate) {
      return { valid: false as const, error: "Lengkapi nama dan rentang tanggal tahun ajaran." };
    }
    return validateAcademicYearTimeWindow(
      {
        name: form.name,
        startDate: new Date(form.startDate),
        endDate: new Date(form.endDate),
      },
      new Date(realTimeInfo.nowIso)
    );
  }, [form.name, form.startDate, form.endDate, realTimeInfo.nowIso]);

  const canStart =
    included.size > 0 &&
    Boolean(form.name.trim() && form.startDate && form.endDate) &&
    timeWindow.valid;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tahun Ajaran</h1>
          <p className="text-sm text-muted-foreground">
            Mulai tahun ajaran baru sekali klik. Semua kelas aktif (termasuk
            kelas kosong) otomatis ikut dipertahankan sesuai kalender berjalan.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-xs text-muted-foreground">
          <Clock className="h-3.5 w-3.5 text-primary" />
          <span>
            Waktu Nyata: {format(new Date(realTimeInfo.nowIso), "dd MMM yyyy")}{" "}
            · Periode {realTimeInfo.academicYearName} ({realTimeInfo.semesterLabel})
          </span>
        </div>
      </div>

      {realTimeInfo.canRecoverToRealTime ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-sm text-amber-900 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">
                Tahun ajaran aktif berbeda dengan periode berjalan ({realTimeInfo.academicYearName} · {realTimeInfo.semesterLabel}).
              </p>
              <p className="text-xs opacity-90">
                Tahun ajaran lama terkunci permanen agar tidak mundur, tetapi jika salah pencet Anda dapat mengembalikan status aktif ke tahun ajaran sekarang.
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0 border-amber-600/40 bg-background hover:bg-amber-500/10"
            disabled={isPending}
            onClick={() => setConfirmRecover(true)}
          >
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
            Pulihkan ke TA {realTimeInfo.academicYearName}
          </Button>
        </div>
      ) : null}

      {/* Mulai tahun ajaran baru */}
      <section className="space-y-5 rounded-2xl border border-border bg-card p-4 sm:p-6">
        <div className="flex items-center gap-2">
          <CalendarPlus className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-semibold">Mulai tahun ajaran baru</h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5 sm:col-span-1">
            <Label className="text-sm">Nama tahun ajaran</Label>
            <Input
              className="h-11 text-base sm:text-sm"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="2027/2028"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-sm">Mulai</Label>
            <Input
              type="date"
              className="h-11 text-base sm:text-sm"
              value={form.startDate}
              onChange={(e) => setForm({ ...form, startDate: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-sm">Berakhir</Label>
            <Input
              type="date"
              className="h-11 text-base sm:text-sm"
              value={form.endDate}
              onChange={(e) => setForm({ ...form, endDate: e.target.value })}
            />
          </div>
        </div>

        {/* Pratinjau perpindahan kelas */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">
              Kelas yang ikut dipindahkan
            </h3>
            <div className="flex gap-3 text-sm">
              <button
                type="button"
                className="text-primary hover:underline"
                onClick={() =>
                  setIncluded(new Set(sourceClasses.map((c) => c.id)))
                }
              >
                Pilih semua
              </button>
              <button
                type="button"
                className="text-muted-foreground hover:underline"
                onClick={() => setIncluded(new Set())}
              >
                Kosongkan
              </button>
            </div>
          </div>

          {plan.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              Belum ada kelas dengan siswa aktif.
            </p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {plan.map((row) => {
                const on = included.has(row.classroomId);
                return (
                  <li key={row.classroomId}>
                    <label
                      className={cn(
                        "flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors",
                        on
                          ? "border-primary/60 bg-primary/5"
                          : "border-border opacity-60"
                      )}
                    >
                      <Checkbox
                        checked={on}
                        onCheckedChange={(c) =>
                          setIncluded((prev) =>
                            toggle(prev, row.classroomId, Boolean(c))
                          )
                        }
                      />
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
                          {row.fromName}
                          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                          {row.toName ? (
                            row.toName
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-600">
                              <GraduationCap className="h-4 w-4" />
                              Lulus
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {row.students} siswa
                        </p>
                      </div>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Opsi */}
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Ikut dibawa ke tahun baru</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [
                ["carryTeaching", "Guru pengajar tiap mapel"],
                ["carryHomeroom", "Wali kelas (sesuai nama kelas)"],
                ["carrySchedules", "Jadwal ruangan pelajaran rutin"],
                ["createIntakeClasses", "Kelas X kosong untuk siswa baru"],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex cursor-pointer items-center gap-3 rounded-lg border border-border px-3 py-2.5 text-sm"
              >
                <Checkbox
                  checked={opts[key]}
                  onCheckedChange={(c) =>
                    setOpts((o) => ({ ...o, [key]: Boolean(c) }))
                  }
                />
                {label}
              </label>
            ))}
          </div>
        </div>

        {/* Pengecualian: tinggal kelas */}
        <div className="rounded-xl border border-border">
          <button
            type="button"
            onClick={() => setShowRetained((v) => !v)}
            className="flex w-full items-center justify-between gap-2 p-3 text-left text-sm font-medium"
          >
            <span>
              Ada siswa tinggal kelas?{" "}
              <span className="font-normal text-muted-foreground">
                (opsional
                {retained.size > 0 ? `, ${retained.size} dipilih` : ""})
              </span>
            </span>
            <span className="text-primary">
              {showRetained ? "Tutup" : "Pilih siswa"}
            </span>
          </button>
          {showRetained ? (
            <div className="space-y-3 border-t border-border p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="h-11 pl-9 text-base sm:text-sm"
                  placeholder="Cari nama, NIS, atau kelas"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>
              <ul className="max-h-72 divide-y divide-border overflow-y-auto rounded-lg border border-border">
                {candidates.length === 0 ? (
                  <li className="p-4 text-center text-sm text-muted-foreground">
                    Tidak ada siswa.
                  </li>
                ) : (
                  candidates.map((s) => (
                    <li key={s.studentId}>
                      <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm">
                        <Checkbox
                          checked={retained.has(s.studentId)}
                          onCheckedChange={(c) =>
                            setRetained((prev) =>
                              toggle(prev, s.studentId, Boolean(c))
                            )
                          }
                        />
                        <span className="min-w-0 flex-1 truncate font-medium">
                          {s.name}
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {s.classroomName}
                        </span>
                      </label>
                    </li>
                  ))
                )}
              </ul>
              <p className="text-xs text-muted-foreground">
                Siswa terpilih tetap di tingkat yang sama pada kelas bernama
                sama di tahun baru.
              </p>
            </div>
          ) : null}
        </div>

        {!timeWindow.valid ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{timeWindow.error}</span>
          </div>
        ) : null}

        {/* Ringkasan + aksi */}
        <div className="flex flex-col gap-3 rounded-xl bg-muted/50 p-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">
            <span className="font-semibold">{summary.promoted}</span> naik
            kelas ·{" "}
            <span className="font-semibold">{summary.graduated}</span> lulus ·{" "}
            <span className="font-semibold">{summary.stay}</span> tinggal kelas
            {summary.intake > 0 ? (
              <>
                {" "}
                · <span className="font-semibold">{summary.intake}</span> kelas
                X baru
              </>
            ) : null}
          </p>
          <Button
            className="h-11 sm:h-10"
            disabled={isPending || !canStart}
            onClick={() => setConfirmStart(true)}
          >
            <CalendarPlus className="mr-2 h-4 w-4" />
            Mulai Tahun Ajaran Baru
          </Button>
        </div>
      </section>

      {/* Daftar tahun & semester */}
      <section className="space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-6">
        <h2 className="text-base font-semibold">
          Daftar tahun ajaran &amp; semester
        </h2>
        {years.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Belum ada tahun ajaran.
          </p>
        ) : (
          years.map((y) => (
            <div
              key={y.id}
              className="flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{y.name}</span>
                  {y.isCurrent ? <Badge>Aktif</Badge> : null}
                </div>
                <p className="text-xs text-muted-foreground">
                  {format(new Date(y.startDate), "dd MMM yyyy")} –{" "}
                  {format(new Date(y.endDate), "dd MMM yyyy")}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {y.semesters.map((sem) => {
                  const locked = Boolean(sem.lockReason) && !sem.isCurrent;
                  return (
                    <Button
                      key={sem.id}
                      size="sm"
                      title={locked ? (sem.lockReason ?? undefined) : undefined}
                      className="h-10 sm:h-8"
                      variant={sem.isCurrent ? "default" : "outline"}
                      disabled={isPending || sem.isCurrent || locked}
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
                      ) : locked ? (
                        <Lock className="mr-1 h-3.5 w-3.5 text-muted-foreground" />
                      ) : null}
                      Semester {sem.name}
                    </Button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </section>

      <ConfirmDialog
        open={confirmStart}
        onOpenChange={setConfirmStart}
        title={`Mulai tahun ajaran ${form.name}?`}
        description={`${summary.promoted} siswa naik kelas, ${summary.graduated} siswa lulus menjadi alumni, ${summary.stay} tinggal kelas. Tahun ajaran baru langsung aktif. Riwayat kelas dan nilai tahun lama tetap tersimpan.`}
        confirmLabel="Ya, Mulai Sekarang"
        destructive={false}
        loading={isPending}
        onConfirm={handleStart}
      />

      <ConfirmDialog
        open={confirmRecover}
        onOpenChange={setConfirmRecover}
        title={`Pulihkan periode aktif ke ${realTimeInfo.academicYearName} (${realTimeInfo.semesterLabel})?`}
        description="Hanya mengembalikan penanda tahun ajaran & semester aktif ke waktu sekarang jika sebelumnya salah pilih atau uji coba."
        confirmLabel="Ya, Pulihkan Sekarang"
        destructive={false}
        loading={isPending}
        onConfirm={() => {
          startTransition(async () => {
            const res = await recoverCurrentAcademicPeriodAction();
            setConfirmRecover(false);
            if (!res.success || !res.data) {
              toast.error(res.error ?? "Gagal memulihkan tahun ajaran berjalan");
              return;
            }
            toast.success(
              `Dipulihkan ke ${res.data.academicYearName} Semester ${res.data.semesterName}`
            );
          });
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmSemester)}
        onOpenChange={(o) => !o && setConfirmSemester(null)}
        title={`Aktifkan Semester ${confirmSemester?.name ?? ""} (${confirmSemester?.yearName ?? ""})?`}
        description="Tahun ajaran dan semester aktif sistem akan beralih ke pilihan ini."
        confirmLabel="Ya, Aktifkan Semester"
        destructive={false}
        loading={isPending}
        onConfirm={() => {
          if (!confirmSemester) return;
          startTransition(async () => {
            const res = await setActiveSemesterAction(confirmSemester.id);
            if (!res.success) {
              toast.error(res.error ?? "Gagal mengaktifkan semester");
              setConfirmSemester(null);
              return;
            }
            toast.success(
              `Semester ${confirmSemester.name} (${confirmSemester.yearName}) diaktifkan`
            );
            setConfirmSemester(null);
          });
        }}
      />
    </div>
  );
}
