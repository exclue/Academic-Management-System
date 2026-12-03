"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { ArrowLeft, CheckCheck, ClipboardList, Eye, Search } from "lucide-react";
import { toast } from "sonner";
import { bulkGradeSubmissionsAction } from "@/services/teacher-actions";
import type { TeacherAssignmentOverview } from "@/services/teacher-queries";
import { getAgeTag, getGradingTag } from "@/lib/assignment-tags";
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
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  AgeTagBadge,
  GradingTagBadge,
} from "@/components/teacher/assignment-tags";

export interface TeacherSubmissionRow {
  id: string;
  studentName: string;
  nis: string;
  classroomId: string;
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

const GRADING_FILTERS = [
  { value: "ALL", label: "Semua Tugas" },
  { value: "NOT_ALL_GRADED", label: "Belum semua dinilai" },
  { value: "ALL_GRADED", label: "Sudah dinilai semua" },
  { value: "NEW", label: "Tugas baru" },
  { value: "OLD", label: "Tugas lama" },
];

export function SubmissionsWorkspace({
  assignments,
  submissions,
  initialAssignmentId,
}: {
  assignments: TeacherAssignmentOverview[];
  submissions: TeacherSubmissionRow[];
  initialAssignmentId?: string;
}) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(
    initialAssignmentId && assignments.some((a) => a.id === initialAssignmentId)
      ? initialAssignmentId
      : null
  );

  const selected = assignments.find((a) => a.id === selectedId) ?? null;

  return selected ? (
    <AssignmentGrading
      key={selected.id}
      assignment={selected}
      rows={submissions.filter((s) => s.assignmentId === selected.id)}
      onBack={() => {
        setSelectedId(null);
        router.replace("/teacher/submissions");
      }}
    />
  ) : (
    <AssignmentPicker assignments={assignments} onSelect={setSelectedId} />
  );
}

// ------------------------------------------------------------------
// Langkah 1: pilih tugas yang pernah dikirim guru
// ------------------------------------------------------------------
function AssignmentPicker({
  assignments,
  onSelect,
}: {
  assignments: TeacherAssignmentOverview[];
  onSelect: (id: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assignments.filter((a) => {
      if (a.status === "ARCHIVED" || a.status === "DRAFT") return false;
      if (
        q &&
        !a.title.toLowerCase().includes(q) &&
        !a.subjectName.toLowerCase().includes(q) &&
        !a.classes.some((c) => c.classroomName.toLowerCase().includes(q))
      )
        return false;
      if (filter === "NEW") return getAgeTag(a.createdAt) === "NEW";
      if (filter === "OLD") return getAgeTag(a.createdAt) === "OLD";
      if (filter === "NOT_ALL_GRADED" || filter === "ALL_GRADED")
        return getGradingTag(a.classes) === filter;
      return true;
    });
  }, [assignments, search, filter]);

  const needGrading = assignments.filter(
    (a) => a.status === "PUBLISHED" && getGradingTag(a.classes) === "NOT_ALL_GRADED"
  ).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Penilaian &amp; Grading
        </h1>
        <p className="text-sm text-muted-foreground">
          Pilih tugas yang pernah Anda kirim, lalu nilai pengumpulan siswa
          langsung dari sana.{" "}
          {needGrading > 0
            ? `${needGrading} tugas masih menunggu penilaian.`
            : "Semua pengumpulan sudah dinilai."}
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="relative sm:col-span-2">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari judul tugas, mapel, atau kelas..."
            className="bg-card pl-9"
          />
        </div>
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="bg-card">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {GRADING_FILTERS.map((f) => (
              <SelectItem key={f.value} value={f.value}>
                {f.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Tidak ada tugas"
          description="Buat tugas di menu Tugas & Materi, maka tugas tersebut otomatis muncul di sini untuk dinilai."
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {visible.map((a) => {
            const submitted = a.classes.reduce((s, c) => s + c.submitted, 0);
            const graded = a.classes.reduce((s, c) => s + c.graded, 0);
            const total = a.classes.reduce((s, c) => s + c.totalStudents, 0);
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => onSelect(a.id)}
                className="rounded-xl border border-border bg-card p-4 text-left transition hover:border-primary/50 hover:shadow-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{a.title}</span>
                  <AgeTagBadge tag={getAgeTag(a.createdAt)} />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {a.subjectName} · {a.classes.map((c) => c.classroomName).join(", ")}
                </p>
                <p className="text-xs text-muted-foreground">
                  Dikirim {format(new Date(a.createdAt), "dd MMM yyyy")} ·
                  Deadline {format(new Date(a.dueDate), "dd MMM yyyy")}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <GradingTagBadge tag={getGradingTag(a.classes)} />
                  <span className="text-xs text-muted-foreground">
                    {submitted}/{total} mengumpulkan · {graded} dinilai
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------
// Langkah 2: nilai pengumpulan untuk satu tugas
// ------------------------------------------------------------------
function AssignmentGrading({
  assignment,
  rows,
  onBack,
}: {
  assignment: TeacherAssignmentOverview;
  rows: TeacherSubmissionRow[];
  onBack: () => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [scores, setScores] = useState<Record<string, string>>({});
  const [feedbacks, setFeedbacks] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((s) => {
      if (classFilter !== "ALL" && s.classroomId !== classFilter) return false;
      if (statusFilter === "PENDING" && s.status === "GRADED") return false;
      if (statusFilter === "GRADED" && s.status !== "GRADED") return false;
      if (
        q &&
        !s.studentName.toLowerCase().includes(q) &&
        !s.nis.toLowerCase().includes(q)
      )
        return false;
      return true;
    });
  }, [rows, search, classFilter, statusFilter]);

  const dirtyCount = Object.values(scores).filter((v) => v !== "").length;
  const tag = getGradingTag(assignment.classes);

  function handleSave() {
    const payload = Object.entries(scores)
      .filter(([, v]) => v !== "" && !Number.isNaN(Number(v)))
      .map(([submissionId, v]) => ({
        submissionId,
        rawScore: Number(v),
        feedback: feedbacks[submissionId],
      }));
    if (payload.length === 0) {
      toast.info("Isi minimal satu nilai sebelum menyimpan.");
      return;
    }
    startTransition(async () => {
      const res = await bulkGradeSubmissionsAction(payload);
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Gagal menyimpan nilai");
        return;
      }
      setScores({});
      setFeedbacks({});
      toast.success(`${res.data.updated} pengumpulan berhasil dinilai.`);
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      <Button variant="ghost" size="sm" className="-ml-2" onClick={onBack}>
        <ArrowLeft className="mr-1.5 h-4 w-4" />
        Kembali ke Daftar Tugas
      </Button>

      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-bold tracking-tight">{assignment.title}</h1>
          <AgeTagBadge tag={getAgeTag(assignment.createdAt)} />
          <GradingTagBadge tag={tag} />
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {assignment.subjectName} · Nilai maksimal {assignment.maxScore} ·
          Deadline {format(new Date(assignment.dueDate), "dd MMM yyyy, HH:mm")}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {assignment.classes.map((c) => (
            <span
              key={c.classroomId}
              className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs"
            >
              <strong>{c.classroomName}</strong> · {c.submitted}/{c.totalStudents}{" "}
              kumpul · {c.pending} belum dinilai
            </span>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama atau NIS siswa..."
            className="bg-card pl-9"
          />
        </div>
        <Select value={classFilter} onValueChange={setClassFilter}>
          <SelectTrigger className="bg-card">
            <SelectValue placeholder="Kelas" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Semua Kelas</SelectItem>
            {assignment.classes.map((c) => (
              <SelectItem key={c.classroomId} value={c.classroomId}>
                {c.classroomName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="bg-card">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Semua Status</SelectItem>
            <SelectItem value="PENDING">Belum dinilai</SelectItem>
            <SelectItem value="GRADED">Sudah dinilai</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Isi nilai (0–{assignment.maxScore}) langsung di tabel, lalu simpan
          sekaligus.
        </p>
        <Button onClick={handleSave} disabled={isPending || dirtyCount === 0}>
          <CheckCheck className="mr-1.5 h-4 w-4" />
          {isPending ? "Menyimpan..." : `Simpan Nilai (${dirtyCount})`}
        </Button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Siswa</TableHead>
              <TableHead>Kelas</TableHead>
              <TableHead>Waktu Kumpul</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-[110px]">Nilai</TableHead>
              <TableHead className="min-w-[180px]">Feedback</TableHead>
              <TableHead className="text-right">Detail</TableHead>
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
                    <p className="font-medium">{s.studentName}</p>
                    <p className="font-mono text-xs text-muted-foreground">
                      {s.nis}
                    </p>
                  </TableCell>
                  <TableCell className="text-sm">{s.classroomName}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {s.submittedAt
                      ? format(new Date(s.submittedAt), "dd MMM, HH:mm")
                      : "—"}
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
                      className="h-8 font-mono"
                      placeholder={
                        s.finalScore !== null ? String(s.finalScore) : "—"
                      }
                      value={scores[s.id] ?? ""}
                      onChange={(e) =>
                        setScores((p) => ({ ...p, [s.id]: e.target.value }))
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      className="h-8"
                      placeholder={s.feedback ?? "Opsional"}
                      value={feedbacks[s.id] ?? ""}
                      onChange={(e) =>
                        setFeedbacks((p) => ({ ...p, [s.id]: e.target.value }))
                      }
                    />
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
    </div>
  );
}
