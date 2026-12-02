"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { CheckCheck, Eye, Search } from "lucide-react";
import { toast } from "sonner";
import { bulkGradeSubmissionsAction } from "@/services/teacher-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { StatusBadge } from "@/components/shared/status-badge";

export interface TeacherSubmissionRow {
  id: string;
  studentName: string;
  nis: string;
  classroomName: string;
  assignmentId: string;
  assignmentTitle: string;
  subjectName: string;
  maxScore: number;
  status: string;
  isLate: boolean;
  submittedAt: string | null;
  finalScore: number | null;
  feedback: string | null;
}

export function SubmissionsWorkspace({
  submissions,
}: {
  submissions: TeacherSubmissionRow[];
}) {
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [bulkScores, setBulkScores] = useState<Record<string, string>>({});
  const [bulkFeedback, setBulkFeedback] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return submissions.filter((s) => {
      if (
        q &&
        !s.studentName.toLowerCase().includes(q) &&
        !s.assignmentTitle.toLowerCase().includes(q) &&
        !s.classroomName.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (statusFilter !== "ALL" && s.status !== statusFilter) return false;
      return true;
    });
  }, [submissions, search, statusFilter]);

  const bulkCandidates = useMemo(
    () =>
      filtered.filter(
        (s) =>
          s.status === "SUBMITTED" ||
          s.status === "LATE_SUBMITTED" ||
          s.status === "GRADED"
      ),
    [filtered]
  );

  function handleBulkSave() {
    const payload = Object.entries(bulkScores)
      .filter(([, val]) => val !== "" && !Number.isNaN(Number(val)))
      .map(([submissionId, val]) => ({
        submissionId,
        rawScore: Number(val),
        feedback: bulkFeedback[submissionId],
      }));

    if (payload.length === 0) {
      toast.info("Masukkan minimal satu nilai sebelum menyimpan bulk grading.");
      return;
    }

    startTransition(async () => {
      const res = await bulkGradeSubmissionsAction(payload);
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Gagal menyimpan nilai massal");
        return;
      }
      setBulkScores({});
      toast.success(`${res.data.updated} pengumpulan berhasil dinilai.`);
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Pengumpulan &amp; Penilaian Tugas
        </h1>
        <p className="text-sm text-muted-foreground">
          Periksa jawaban teks atau dokumen siswa, nilai satu per satu, atau
          gunakan mode Bulk Grading.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="relative sm:col-span-2">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama siswa, kelas, atau judul tugas..."
            className="pl-9 bg-card"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="bg-card">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Semua Status</SelectItem>
            <SelectItem value="SUBMITTED">Submitted</SelectItem>
            <SelectItem value="LATE_SUBMITTED">Late Submitted</SelectItem>
            <SelectItem value="GRADED">Graded</SelectItem>
            <SelectItem value="REVISION_REQUESTED">Revision Needed</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Tabs defaultValue="list">
        <TabsList>
          <TabsTrigger value="list">
            Daftar Pengumpulan ({filtered.length})
          </TabsTrigger>
          <TabsTrigger value="bulk">
            Bulk Grading ({bulkCandidates.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="list" className="mt-4">
          <div className="rounded-xl border border-border bg-card overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Siswa</TableHead>
                  <TableHead>Kelas</TableHead>
                  <TableHead>Tugas</TableHead>
                  <TableHead>Waktu Kumpul</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Nilai</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="h-24 text-center text-sm text-muted-foreground"
                    >
                      Belum ada pengumpulan yang cocok.
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell>
                        <div>
                          <p className="font-medium">{s.studentName}</p>
                          <p className="font-mono text-xs text-muted-foreground">
                            {s.nis}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm">
                        {s.classroomName}
                      </TableCell>
                      <TableCell>
                        <div>
                          <p className="font-medium">{s.assignmentTitle}</p>
                          <p className="text-xs text-muted-foreground">
                            {s.subjectName}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {s.submittedAt
                          ? format(new Date(s.submittedAt), "dd MMM, HH:mm")
                          : "—"}
                      </TableCell>
                      <TableCell>
                        <StatusBadge value={s.status} />
                      </TableCell>
                      <TableCell className="font-mono font-semibold">
                        {s.finalScore !== null
                          ? `${s.finalScore}/${s.maxScore}`
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/teacher/submissions/${s.id}`}>
                            <Eye className="mr-1.5 h-3.5 w-3.5" />
                            Periksa
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="bulk" className="mt-4 space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-border bg-card p-4">
            <p className="text-sm text-muted-foreground">
              Isi nilai secara berurutan pada tabel di bawah lalu simpan
              sekaligus.
            </p>
            <Button onClick={handleBulkSave} disabled={isPending}>
              <CheckCheck className="mr-1.5 h-4 w-4" />
              {isPending ? "Menyimpan..." : "Simpan Bulk Grading"}
            </Button>
          </div>

          <div className="rounded-xl border border-border bg-card overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Siswa</TableHead>
                  <TableHead>Tugas &amp; Kelas</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-[120px]">Nilai</TableHead>
                  <TableHead>Feedback Singkat</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {bulkCandidates.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">
                      {s.studentName}
                    </TableCell>
                    <TableCell className="text-xs">
                      <p className="font-medium">{s.assignmentTitle}</p>
                      <p className="text-muted-foreground">{s.classroomName}</p>
                    </TableCell>
                    <TableCell>
                      <StatusBadge value={s.status} />
                    </TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        min={0}
                        max={s.maxScore}
                        step="0.5"
                        placeholder={
                          s.finalScore !== null ? String(s.finalScore) : "0-100"
                        }
                        value={bulkScores[s.id] ?? ""}
                        onChange={(e) =>
                          setBulkScores((prev) => ({
                            ...prev,
                            [s.id]: e.target.value,
                          }))
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        placeholder={s.feedback ?? "Feedback (opsional)"}
                        value={bulkFeedback[s.id] ?? ""}
                        onChange={(e) =>
                          setBulkFeedback((prev) => ({
                            ...prev,
                            [s.id]: e.target.value,
                          }))
                        }
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
