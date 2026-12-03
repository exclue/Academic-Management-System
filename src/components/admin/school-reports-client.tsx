"use client";

import { useMemo, useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { exportRowsToExcel, exportTableToPdf } from "@/lib/export-utils";
import { Button } from "@/components/ui/button";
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

export interface ReportGradeRow {
  studentName: string;
  nis: string;
  majorCode: string;
  gradeCode: string;
  classroomName: string;
  subjectName: string;
  assignmentTitle: string;
  academicYearName: string;
  semesterName: string;
  finalScore: number;
  maxScore: number;
}

export function SchoolReportsClient({
  rows,
  academicYears,
  majors,
  gradeLevels,
  classrooms,
  subjects,
}: {
  rows: ReportGradeRow[];
  academicYears: string[];
  majors: string[];
  gradeLevels: string[];
  classrooms: string[];
  subjects: string[];
}) {
  const [yearFilter, setYearFilter] = useState("ALL");
  const [majorFilter, setMajorFilter] = useState("ALL");
  const [gradeFilter, setGradeFilter] = useState("ALL");
  const [classFilter, setClassFilter] = useState("ALL");
  const [subjectFilter, setSubjectFilter] = useState("ALL");

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (yearFilter !== "ALL" && r.academicYearName !== yearFilter) return false;
      if (majorFilter !== "ALL" && r.majorCode !== majorFilter) return false;
      if (gradeFilter !== "ALL" && r.gradeCode !== gradeFilter) return false;
      if (classFilter !== "ALL" && r.classroomName !== classFilter) return false;
      if (subjectFilter !== "ALL" && r.subjectName !== subjectFilter)
        return false;
      return true;
    });
  }, [rows, yearFilter, majorFilter, gradeFilter, classFilter, subjectFilter]);

  async function exportExcel() {
    try {
      const data = filtered.map((r) => ({
        NIS: r.nis,
        "Nama Siswa": r.studentName,
        Jurusan: r.majorCode,
        Tingkat: r.gradeCode,
        Kelas: r.classroomName,
        "Tahun Ajaran": r.academicYearName,
        Semester: r.semesterName,
        "Mata Pelajaran": r.subjectName,
        Tugas: r.assignmentTitle,
        Nilai: r.finalScore,
        Maksimal: r.maxScore,
      }));
      if (data.length === 0) {
        toast.info("Tidak ada baris laporan untuk diekspor.");
        return;
      }
      await exportRowsToExcel(
        data,
        "LaporanSekolah",
        "laporan-akademik-sekolah.xlsx"
      );
      toast.success("Laporan Excel berhasil diunduh");
    } catch (error) {
      console.error("[Report Excel Export Error]", error);
      toast.error("Gagal mengekspor laporan ke Excel");
    }
  }

  async function exportPdf() {
    try {
      if (filtered.length === 0) {
        toast.info("Tidak ada baris laporan untuk diekspor.");
        return;
      }
      await exportTableToPdf({
        title: "Laporan Akademik Sekolah — Academic Management System",
        head: [
          [
            "NIS",
            "Siswa",
            "Kelas",
            "TA / Sem",
            "Mata Pelajaran",
            "Tugas",
            "Nilai",
          ],
        ],
        body: filtered.map((r) => [
          r.nis,
          r.studentName,
          r.classroomName,
          `${r.academicYearName} (${r.semesterName})`,
          r.subjectName,
          r.assignmentTitle,
          `${r.finalScore}/${r.maxScore}`,
        ]),
        fileName: "laporan-akademik-sekolah.pdf",
      });
      toast.success("Laporan PDF berhasil diunduh");
    } catch (error) {
      console.error("[Report PDF Export Error]", error);
      toast.error("Gagal mengekspor laporan ke PDF");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Laporan Akademik Sekolah
          </h1>
          <p className="text-sm text-muted-foreground">
            Filter laporan berdasarkan tahun ajaran, jurusan, tingkat, kelas,
            dan mata pelajaran lalu ekspor ke Excel atau PDF.
          </p>
        </div>

        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={exportExcel}>
            <FileSpreadsheet className="mr-1.5 h-4 w-4" />
            Ekspor Excel
          </Button>
          <Button variant="outline" size="sm" onClick={exportPdf}>
            <Download className="mr-1.5 h-4 w-4" />
            Ekspor PDF
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-5">
        <Select value={yearFilter} onValueChange={setYearFilter}>
          <SelectTrigger className="bg-card">
            <SelectValue placeholder="Tahun Ajaran" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Semua TA</SelectItem>
            {academicYears.map((y) => (
              <SelectItem key={y} value={y}>
                {y}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={majorFilter} onValueChange={setMajorFilter}>
          <SelectTrigger className="bg-card">
            <SelectValue placeholder="Jurusan" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Semua Jurusan</SelectItem>
            {majors.map((m) => (
              <SelectItem key={m} value={m}>
                {m}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={gradeFilter} onValueChange={setGradeFilter}>
          <SelectTrigger className="bg-card">
            <SelectValue placeholder="Tingkat" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Semua Tingkat</SelectItem>
            {gradeLevels.map((g) => (
              <SelectItem key={g} value={g}>
                Kelas {g}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={classFilter} onValueChange={setClassFilter}>
          <SelectTrigger className="bg-card">
            <SelectValue placeholder="Kelas" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Semua Kelas</SelectItem>
            {classrooms.map((c) => (
              <SelectItem key={c} value={c}>
                {c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={subjectFilter} onValueChange={setSubjectFilter}>
          <SelectTrigger className="bg-card">
            <SelectValue placeholder="Mapel" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Semua Mapel</SelectItem>
            {subjects.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <SearchableBlock placeholder="Cari nama siswa, NIS, atau judul tugas...">
      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Siswa</TableHead>
              <TableHead>Kelas</TableHead>
              <TableHead>TA / Sem</TableHead>
              <TableHead>Mata Pelajaran</TableHead>
              <TableHead>Tugas</TableHead>
              <TableHead className="text-right">Nilai</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="h-24 text-center text-sm text-muted-foreground"
                >
                  Tidak ada data laporan yang cocok dengan filter.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((r, i) => (
                <TableRow
                  key={`${r.nis}-${r.assignmentTitle}-${i}`}
                  data-search={`${r.studentName} ${r.nis} ${r.assignmentTitle}`}
                >
                  <TableCell>
                    <p className="font-medium">{r.studentName}</p>
                    <p className="font-mono text-xs text-muted-foreground">
                      {r.nis}
                    </p>
                  </TableCell>
                  <TableCell className="text-sm">{r.classroomName}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {r.academicYearName} ({r.semesterName})
                  </TableCell>
                  <TableCell className="text-sm">{r.subjectName}</TableCell>
                  <TableCell className="text-sm">{r.assignmentTitle}</TableCell>
                  <TableCell className="text-right font-mono font-semibold text-primary">
                    {r.finalScore} / {r.maxScore}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
          </SearchableBlock>
    </div>
  );
}
