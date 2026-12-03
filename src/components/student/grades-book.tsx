"use client";

import { useMemo, useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { Badge } from "@/components/ui/badge";
import { SearchableBlock } from "@/components/shared/searchable-block";

export interface StudentSubjectBook {
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  teacherName: string | null;
}

export interface StudentGradeItem {
  id: string;
  subjectId: string;
  semesterId: string;
  assignmentTitle: string;
  assignmentType: string;
  maxScore: number;
  weight: number;
  finalScore: number;
  feedback: string | null;
}

export function StudentGradesBook({
  subjects,
  grades,
  semesters,
}: {
  subjects: StudentSubjectBook[];
  grades: StudentGradeItem[];
  semesters: { id: string; label: string; isCurrent: boolean }[];
}) {
  const defaultSem =
    semesters.find((s) => s.isCurrent)?.id ?? semesters[0]?.id ?? "ALL";
  const [semesterFilter, setSemesterFilter] = useState(defaultSem);

  const visibleGrades = useMemo(() => {
    if (semesterFilter === "ALL") return grades;
    return grades.filter((g) => g.semesterId === semesterFilter);
  }, [grades, semesterFilter]);

  function computeWeightedAvg(list: StudentGradeItem[]): number | null {
    if (list.length === 0) return null;
    let wSum = 0;
    let wTotal = 0;
    for (const g of list) {
      const normalized = (g.finalScore / g.maxScore) * 100;
      wSum += normalized * g.weight;
      wTotal += g.weight;
    }
    return wTotal > 0 ? Number((wSum / wTotal).toFixed(1)) : null;
  }

  // Merge taught subjects + any subjects from past semester grades
  const allSubjectIds = new Set<string>(subjects.map((s) => s.subjectId));
  const extraSubjects: StudentSubjectBook[] = [];
  for (const g of visibleGrades) {
    if (!allSubjectIds.has(g.subjectId)) {
      allSubjectIds.add(g.subjectId);
      extraSubjects.push({
        subjectId: g.subjectId,
        subjectCode: "",
        subjectName: `Mata Pelajaran`,
        teacherName: null,
      });
    }
  }

  const subjectBooks = [...subjects, ...extraSubjects];
  const overallAvg = computeWeightedAvg(visibleGrades);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Buku Nilai Akademik (Digital)
          </h1>
          <p className="text-sm text-muted-foreground">
            Perhitungan nilai menggunakan rata-rata tertimbang agar adil
            meskipun jumlah tugas antar mata pelajaran berbeda.
          </p>
        </div>

        <Select value={semesterFilter} onValueChange={setSemesterFilter}>
          <SelectTrigger className="w-[260px] bg-card">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Semua Semester &amp; Tahun Ajaran</SelectItem>
            {semesters.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Overall Summary */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base">
              Ringkasan Rata-rata Keseluruhan
            </CardTitle>
            <CardDescription>
              Berdasarkan {visibleGrades.length} penilaian berbobot pada periode
              terpilih
            </CardDescription>
          </div>
          <div className="text-right">
            <p className="text-3xl font-bold font-mono text-primary">
              {overallAvg ?? "—"}
            </p>
            <p className="text-xs text-muted-foreground">Skala 100</p>
          </div>
        </CardHeader>
      </Card>

      {/* Per-Subject Tables */}
      <div className="space-y-4">
        {subjectBooks.map((subj) => {
          const list = visibleGrades.filter(
            (g) => g.subjectId === subj.subjectId
          );
          const avg = computeWeightedAvg(list);

          return (
            <Card key={subj.subjectId}>
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <div>
                  <CardTitle className="text-base font-semibold">
                    {subj.subjectName}
                  </CardTitle>
                  <CardDescription>
                    {subj.teacherName
                      ? `Pengajar: ${subj.teacherName}`
                      : "Riwayat mata pelajaran"}
                  </CardDescription>
                </div>
                <Badge variant="secondary" className="font-mono text-sm">
                  Rata-rata: {avg ?? "—"}
                </Badge>
              </CardHeader>
              <CardContent>
                <div className="rounded-lg border border-border overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Tugas / Penilaian</TableHead>
                        <TableHead>Kategori</TableHead>
                        <TableHead>Bobot</TableHead>
                        <TableHead>Skor</TableHead>
                        <TableHead>Catatan</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {list.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={5}
                            className="h-16 text-center text-xs text-muted-foreground"
                          >
                            Belum ada tugas atau penilaian pada mata pelajaran
                            ini. Kolom akan terisi otomatis setelah guru
                            memberikan nilai.
                          </TableCell>
                        </TableRow>
                      ) : (
                        list.map((g) => (
                          <TableRow key={g.id} data-search={`${g.assignmentTitle} ${subj.subjectName ?? ""}`}>
                            <TableCell className="font-medium">
                              {g.assignmentTitle}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline">
                                {g.assignmentType}
                              </Badge>
                            </TableCell>
                            <TableCell className="font-mono text-xs">
                              {g.weight}x
                            </TableCell>
                            <TableCell className="font-mono font-semibold text-primary">
                              {g.finalScore} / {g.maxScore}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {g.feedback ?? "—"}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
