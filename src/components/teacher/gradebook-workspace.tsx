"use client";

import { useMemo, useState, useTransition } from "react";
import { Download, FileSpreadsheet, Save } from "lucide-react";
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
}: {
  books: GradebookEntry[];
}) {
  const [isPending, startTransition] = useTransition();
  const [selectedKey, setSelectedKey] = useState(books[0]?.teachingKey ?? "");
  const [edits, setEdits] = useState<Record<string, string>>({});

  const activeBook = useMemo(
    () => books.find((b) => b.teachingKey === selectedKey) ?? books[0],
    [books, selectedKey]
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

  if (!activeBook) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
        Anda belum memiliki penugasan kelas dan mata pelajaran untuk Buku Nilai
        Digital.
      </div>
    );
  }

  const classAvgList = activeBook.students
    .map((s) => Number(computeWeightedAverage(s.id, activeBook)))
    .filter((n) => !Number.isNaN(n));
  const classAverage =
    classAvgList.length > 0
      ? (
          classAvgList.reduce((a, b) => a + b, 0) / classAvgList.length
        ).toFixed(1)
      : "—";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Buku Nilai Digital (Gradebook)
          </h1>
          <p className="text-sm text-muted-foreground">
            Kolom tugas muncul otomatis setiap tugas dibuat. Perubahan nilai di
            sini langsung memperbarui data penilaian utama.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={exportExcel}>
            <FileSpreadsheet className="mr-1.5 h-4 w-4" />
            Unduh Excel
          </Button>
          <Button variant="outline" size="sm" onClick={exportPdf}>
            <Download className="mr-1.5 h-4 w-4" />
            Unduh PDF
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-4">
        <Select value={selectedKey} onValueChange={setSelectedKey}>
          <SelectTrigger className="w-[360px] max-w-full">
            <SelectValue placeholder="Pilih Mapel, Kelas & Semester" />
          </SelectTrigger>
          <SelectContent>
            {books.map((b) => (
              <SelectItem key={b.teachingKey} value={b.teachingKey}>
                {b.subjectName} — {b.classroomName} ({b.semesterLabel})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="text-sm">
          <span className="text-muted-foreground">Rata-rata Kelas: </span>
          <span className="font-mono font-bold text-primary">
            {classAverage}
          </span>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16">Absen</TableHead>
              <TableHead className="min-w-[110px]">NIS</TableHead>
              <TableHead className="min-w-[180px]">Nama Siswa</TableHead>
              {activeBook.assignments.map((a) => (
                <TableHead key={a.id} className="min-w-[145px]">
                  <div className="text-xs">
                    <p className="font-semibold line-clamp-1">{a.title}</p>
                    <p className="text-muted-foreground font-mono">
                      Max {a.maxScore} · w={a.weight}
                    </p>
                  </div>
                </TableHead>
              ))}
              <TableHead className="text-right min-w-[110px]">
                Rata-rata
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {activeBook.students.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={activeBook.assignments.length + 4}
                  className="h-24 text-center text-sm text-muted-foreground"
                >
                  Belum ada siswa aktif pada kelas ini.
                </TableCell>
              </TableRow>
            ) : (
              activeBook.students.map((st, idx) => (
                <TableRow key={st.id}>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {String(idx + 1).padStart(2, "0")}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{st.nis}</TableCell>
                  <TableCell className="font-medium">{st.name}</TableCell>
                  {activeBook.assignments.map((asg) => {
                    const cellKey = `${st.id}:${asg.id}`;
                    const currentVal = activeBook.grades[st.id]?.[asg.id];
                    const draftVal = edits[cellKey];
                    const isDirty = draftVal !== undefined;

                    return (
                      <TableCell key={asg.id}>
                        <div className="flex items-center gap-1">
                          <Input
                            type="number"
                            min={0}
                            max={asg.maxScore}
                            step="0.5"
                            className="h-8 w-20 font-mono text-xs"
                            value={
                              isDirty
                                ? draftVal
                                : currentVal !== undefined
                                  ? String(currentVal)
                                  : ""
                            }
                            placeholder="—"
                            onChange={(e) =>
                              setEdits((prev) => ({
                                ...prev,
                                [cellKey]: e.target.value,
                              }))
                            }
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
                  <TableCell className="text-right font-mono font-bold text-primary">
                    {computeWeightedAverage(st.id, activeBook)}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
