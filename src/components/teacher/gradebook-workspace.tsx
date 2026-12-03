"use client";

import { useMemo, useState, useTransition } from "react";
import { Download, FileSpreadsheet, Save, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { exportRowsToExcel, exportTableToPdf } from "@/lib/export-utils";
import { upsertGradeFromGradebookAction } from "@/services/teacher-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

export interface GradebookEntry {
  teachingKey: string;
  subjectId: string;
  subjectName: string;
  classroomId: string;
  classroomName: string;
  semesterId: string;
  semesterLabel: string;
  isCurrentSemester: boolean;
  students: { id: string; nis: string; name: string }[];
  assignments: {
    id: string;
    title: string;
    maxScore: number;
    weight: number;
  }[];
  grades: Record<string, Record<string, number>>; // studentId -> assignmentId -> finalScore
}

export function GradebookWorkspace({
  books,
  passingGrade = 75,
}: {
  books: GradebookEntry[];
  passingGrade?: number;
}) {
  const [isPending, startTransition] = useTransition();

  // Pilihan bertingkat: Semester -> Mapel -> Kelas (jauh lebih ringkas daripada
  // satu dropdown berisi semua kombinasi).
  const semesterOptions = useMemo(() => {
    const map = new Map<string, { id: string; label: string; current: boolean }>();
    for (const b of books)
      map.set(b.semesterId, {
        id: b.semesterId,
        label: b.semesterLabel,
        current: b.isCurrentSemester,
      });
    return Array.from(map.values());
  }, [books]);

  const initialBook = useMemo(() => {
    const inCurrent = books.filter((b) => b.isCurrentSemester);
    const pool = inCurrent.length > 0 ? inCurrent : books;
    return (
      pool.find((b) => b.assignments.length > 0 && b.students.length > 0) ??
      pool.find((b) => b.students.length > 0) ??
      pool[0]
    );
  }, [books]);

  const [semesterId, setSemesterId] = useState(initialBook?.semesterId ?? "");
  const [subjectId, setSubjectId] = useState(initialBook?.subjectId ?? "");
  const [classroomId, setClassroomId] = useState(initialBook?.classroomId ?? "");
  const [studentSearch, setStudentSearch] = useState("");
  const [edits, setEdits] = useState<Record<string, string>>({});

  const subjectOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of books)
      if (b.semesterId === semesterId) map.set(b.subjectId, b.subjectName);
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [books, semesterId]);

  const classOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of books)
      if (b.semesterId === semesterId && b.subjectId === subjectId)
        map.set(b.classroomId, b.classroomName);
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [books, semesterId, subjectId]);

  function changeSemester(v: string) {
    setSemesterId(v);
    const first = books.find((b) => b.semesterId === v);
    const keep = books.find(
      (b) =>
        b.semesterId === v &&
        b.subjectId === subjectId &&
        b.classroomId === classroomId
    );
    const next = keep ?? first;
    if (next) {
      setSubjectId(next.subjectId);
      setClassroomId(next.classroomId);
    }
    setEdits({});
  }

  function changeSubject(v: string) {
    setSubjectId(v);
    const first = books.find((b) => b.semesterId === semesterId && b.subjectId === v);
    const keep = books.find(
      (b) =>
        b.semesterId === semesterId &&
        b.subjectId === v &&
        b.classroomId === classroomId
    );
    setClassroomId((keep ?? first)?.classroomId ?? "");
    setEdits({});
  }

  const activeBook = useMemo(
    () =>
      books.find(
        (b) =>
          b.semesterId === semesterId &&
          b.subjectId === subjectId &&
          b.classroomId === classroomId
      ),
    [books, semesterId, subjectId, classroomId]
  );

  function computeWeightedAverage(
    studentId: string,
    book: GradebookEntry
  ): string {
    const studentGrades = book.grades[studentId] ?? {};
    let weightedSum = 0;
    let totalWeight = 0;
    for (const asg of book.assignments) {
      const val = studentGrades[asg.id];
      if (val !== undefined) {
        const normalized100 = (val / asg.maxScore) * 100;
        weightedSum += normalized100 * asg.weight;
        totalWeight += asg.weight;
      }
    }
    if (totalWeight === 0) return "—";
    return (weightedSum / totalWeight).toFixed(1);
  }

  function handleSaveCell(studentId: string, assignmentId: string) {
    if (!activeBook) return;
    const cellKey = `${studentId}:${assignmentId}`;
    const raw = edits[cellKey];
    if (raw === undefined || raw === "") return;

    startTransition(async () => {
      const res = await upsertGradeFromGradebookAction({
        assignmentId,
        studentId,
        classroomId: activeBook.classroomId,
        rawScore: Number(raw),
      });
      if (!res.success) {
        toast.error(res.error ?? "Gagal memperbarui nilai");
        return;
      }
      setEdits((prev) => {
        const next = { ...prev };
        delete next[cellKey];
        return next;
      });
      toast.success("Nilai diperbarui");
    });
  }

  async function exportExcel() {
    if (!activeBook) return;
    try {
      const rows = activeBook.students.map((st) => {
        const row: Record<string, string | number> = {
          NIS: st.nis,
          "Nama Siswa": st.name,
        };
        for (const asg of activeBook.assignments) {
          row[asg.title] = activeBook.grades[st.id]?.[asg.id] ?? "";
        }
        row["Rata-rata Tertimbang"] = computeWeightedAverage(st.id, activeBook);
        return row;
      });
      if (rows.length === 0) {
        toast.info("Tidak ada data siswa untuk diekspor.");
        return;
      }
      await exportRowsToExcel(
        rows,
        "BukuNilai",
        `Gradebook-${activeBook.classroomName}-${activeBook.subjectName}.xlsx`
      );
      toast.success("File Excel Buku Nilai berhasil diunduh");
    } catch (error) {
      console.error("[Gradebook Excel Export Error]", error);
      toast.error("Gagal mengekspor Buku Nilai ke Excel");
    }
  }

  async function exportPdf() {
    if (!activeBook) return;
    try {
      const head = [
        [
          "Absen",
          "NIS",
          "Nama Siswa",
          ...activeBook.assignments.map((a) => a.title),
          "Rata-rata",
        ],
      ];

      const body = activeBook.students.map((st, idx) => [
        String(idx + 1).padStart(2, "0"),
        st.nis,
        st.name,
        ...activeBook.assignments.map((a) =>
          activeBook.grades[st.id]?.[a.id] !== undefined
            ? String(activeBook.grades[st.id]![a.id])
            : "—"
        ),
        computeWeightedAverage(st.id, activeBook),
      ]);

      if (body.length === 0) {
        toast.info("Tidak ada data siswa untuk diekspor.");
        return;
      }

      await exportTableToPdf({
        title: `Buku Nilai: ${activeBook.subjectName} — ${activeBook.classroomName}`,
        subtitle: activeBook.semesterLabel,
        head,
        body,
        fileName: `Gradebook-${activeBook.classroomName}-${activeBook.subjectName}.pdf`,
      });
      toast.success("File PDF Buku Nilai berhasil diunduh");
    } catch (error) {
      console.error("[Gradebook PDF Export Error]", error);
      toast.error("Gagal mengekspor Buku Nilai ke PDF");
    }
  }

  if (books.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
        Anda belum memiliki penugasan kelas dan mata pelajaran untuk Buku Nilai
        Digital.
      </div>
    );
  }

  const visibleStudents = (activeBook?.students ?? []).filter((st) => {
    const q = studentSearch.trim().toLowerCase();
    return (
      !q || st.name.toLowerCase().includes(q) || st.nis.toLowerCase().includes(q)
    );
  });

  const classAvgList = activeBook
    ? activeBook.students
        .map((st) => Number(computeWeightedAverage(st.id, activeBook)))
        .filter((n) => !Number.isNaN(n))
    : [];
  const classAverage =
    classAvgList.length > 0
      ? (classAvgList.reduce((a, b) => a + b, 0) / classAvgList.length).toFixed(1)
      : "—";

  function columnAverage(asgId: string, maxScore: number): string {
    if (!activeBook) return "—";
    const vals = activeBook.students
      .map((st) => activeBook.grades[st.id]?.[asgId])
      .filter((v): v is number => v !== undefined);
    if (vals.length === 0) return "—";
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    return ((avg / maxScore) * 100).toFixed(1);
  }

  function avgTone(avg: string) {
    const n = Number(avg);
    if (Number.isNaN(n)) return "text-muted-foreground";
    return n >= passingGrade ? "text-[#2B5937]" : "text-[#8C342E]";
  }

  const dirtyEntries = Object.entries(edits).filter(([, v]) => v !== "");

  function handleSaveAll() {
    if (!activeBook || dirtyEntries.length === 0) return;
    const book = activeBook;
    startTransition(async () => {
      let ok = 0;
      let failed = 0;
      const remaining = { ...edits };
      for (const [cellKey, raw] of dirtyEntries) {
        const [studentId, assignmentId] = cellKey.split(":");
        const res = await upsertGradeFromGradebookAction({
          assignmentId: assignmentId!,
          studentId: studentId!,
          classroomId: book.classroomId,
          rawScore: Number(raw),
        });
        if (res.success) {
          ok++;
          delete remaining[cellKey];
        } else {
          failed++;
        }
      }
      setEdits(remaining);
      if (ok > 0) toast.success(`${ok} nilai berhasil disimpan`);
      if (failed > 0) toast.error(`${failed} nilai gagal disimpan`);
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Buku Nilai Digital
          </h1>
          <p className="text-sm text-muted-foreground">
            Kolom tugas muncul otomatis setiap tugas dibuat. Ubah nilai langsung
            di tabel lalu tekan Enter atau “Simpan Semua”.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={exportExcel} disabled={!activeBook}>
            <FileSpreadsheet className="mr-1.5 h-4 w-4" />
            Unduh Excel
          </Button>
          <Button variant="outline" size="sm" onClick={exportPdf} disabled={!activeBook}>
            <Download className="mr-1.5 h-4 w-4" />
            Unduh PDF
          </Button>
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-border bg-card p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">Semester</p>
            <Select value={semesterId} onValueChange={changeSemester}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {semesterOptions.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.label}
                    {s.current ? " (berjalan)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">Mata Pelajaran</p>
            <Select value={subjectId} onValueChange={changeSubject}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {subjectOptions.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">Kelas</p>
            <Select
              value={classroomId}
              onValueChange={(v) => {
                setClassroomId(v);
                setEdits({});
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {classOptions.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-sm flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              placeholder="Cari nama atau NIS siswa..."
              className="pl-9"
            />
          </div>
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <span>
              <span className="text-muted-foreground">Rata-rata Kelas: </span>
              <span className={cn("font-mono font-bold", avgTone(classAverage))}>
                {classAverage}
              </span>
            </span>
            <span className="text-xs text-muted-foreground">KKM {passingGrade}</span>
            {dirtyEntries.length > 0 ? (
              <Button size="sm" onClick={handleSaveAll} disabled={isPending}>
                <Save className="mr-1.5 h-3.5 w-3.5" />
                {isPending ? "Menyimpan..." : `Simpan Semua (${dirtyEntries.length})`}
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      {!activeBook ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
          Kombinasi semester, mapel, dan kelas ini tidak tersedia.
        </div>
      ) : (
        <div className="max-h-[70vh] overflow-auto rounded-xl border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="sticky left-0 top-0 z-30 w-14 bg-card">
                  Absen
                </TableHead>
                <TableHead className="sticky top-0 z-20 min-w-[100px] bg-card">
                  NIS
                </TableHead>
                <TableHead className="sticky top-0 z-20 min-w-[180px] bg-card">
                  Nama Siswa
                </TableHead>
                {activeBook.assignments.map((a) => (
                  <TableHead key={a.id} className="sticky top-0 z-10 min-w-[150px] bg-card">
                    <div className="text-xs">
                      <p className="line-clamp-2 font-semibold">{a.title}</p>
                      <p className="font-mono text-muted-foreground">
                        Max {a.maxScore} · bobot {a.weight}
                      </p>
                    </div>
                  </TableHead>
                ))}
                <TableHead className="sticky top-0 z-10 min-w-[100px] bg-card text-right">
                  Rata-rata
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {activeBook.assignments.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="h-24 text-center text-sm text-muted-foreground"
                  >
                    Belum ada tugas pada semester ini. Buat tugas di menu Tugas
                    &amp; Materi agar kolom nilai muncul.
                  </TableCell>
                </TableRow>
              ) : null}
              {activeBook.students.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={activeBook.assignments.length + 4}
                    className="h-24 text-center text-sm text-muted-foreground"
                  >
                    Belum ada siswa aktif pada kelas ini.
                  </TableCell>
                </TableRow>
              ) : visibleStudents.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={activeBook.assignments.length + 4}
                    className="h-24 text-center text-sm text-muted-foreground"
                  >
                    Tidak ada siswa yang cocok dengan pencarian.
                  </TableCell>
                </TableRow>
              ) : (
                visibleStudents.map((st) => {
                  const idx = activeBook.students.findIndex((x) => x.id === st.id);
                  const avg = computeWeightedAverage(st.id, activeBook);
                  return (
                    <TableRow key={st.id}>
                      <TableCell className="sticky left-0 z-10 bg-card font-mono text-xs text-muted-foreground">
                        {String(idx + 1).padStart(2, "0")}
                      </TableCell>
                      <TableCell className="font-mono text-xs">{st.nis}</TableCell>
                      <TableCell className="font-medium">{st.name}</TableCell>
                      {activeBook.assignments.map((asg) => {
                        const cellKey = `${st.id}:${asg.id}`;
                        const currentVal = activeBook.grades[st.id]?.[asg.id];
                        const draftVal = edits[cellKey];
                        const isDirty = draftVal !== undefined;
                        const shown = isDirty
                          ? draftVal
                          : currentVal !== undefined
                            ? String(currentVal)
                            : "";
                        const low =
                          currentVal !== undefined &&
                          !isDirty &&
                          (currentVal / asg.maxScore) * 100 < passingGrade;
                        return (
                          <TableCell key={asg.id}>
                            <div className="flex items-center gap-1">
                              <Input
                                type="number"
                                min={0}
                                max={asg.maxScore}
                                step="0.5"
                                className={cn(
                                  "h-8 w-20 font-mono text-xs",
                                  isDirty && "border-primary",
                                  low && "text-[#8C342E]"
                                )}
                                value={shown}
                                placeholder="—"
                                onChange={(e) =>
                                  setEdits((prev) => ({
                                    ...prev,
                                    [cellKey]: e.target.value,
                                  }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    handleSaveCell(st.id, asg.id);
                                  }
                                }}
                              />
                              {isDirty ? (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 text-primary"
                                  disabled={isPending}
                                  onClick={() => handleSaveCell(st.id, asg.id)}
                                  title="Simpan nilai"
                                >
                                  <Save className="h-3.5 w-3.5" />
                                </Button>
                              ) : null}
                            </div>
                          </TableCell>
                        );
                      })}
                      <TableCell
                        className={cn("text-right font-mono font-bold", avgTone(avg))}
                      >
                        {avg}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
              {activeBook.assignments.length > 0 && activeBook.students.length > 0 ? (
                <TableRow className="bg-muted/40">
                  <TableCell colSpan={3} className="sticky left-0 text-xs font-semibold">
                    Rata-rata kolom (skala 100)
                  </TableCell>
                  {activeBook.assignments.map((a) => (
                    <TableCell key={a.id} className="font-mono text-xs font-semibold">
                      {columnAverage(a.id, a.maxScore)}
                    </TableCell>
                  ))}
                  <TableCell className="text-right font-mono text-xs font-bold">
                    {classAverage}
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
