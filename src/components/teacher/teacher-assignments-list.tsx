"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { Archive, ClipboardCheck, Pencil, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { archiveTeacherAssignmentAction } from "@/services/teacher-actions";
import type { TeacherAssignmentOverview } from "@/services/teacher-queries";
import { getAgeTag, getGradingTag } from "@/lib/assignment-tags";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import {
  AgeTagBadge,
  GradingTagBadge,
} from "@/components/teacher/assignment-tags";

const STATUS_LABEL: Record<string, string> = {
  PUBLISHED: "Published",
  DRAFT: "Draft",
  ARCHIVED: "Diarsipkan",
};

export function TeacherAssignmentsList({
  assignments,
}: {
  assignments: TeacherAssignmentOverview[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ACTIVE");
  const [toArchive, setToArchive] = useState<TeacherAssignmentOverview | null>(
    null
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assignments.filter((a) => {
      if (status === "ACTIVE" && a.status === "ARCHIVED") return false;
      if (status !== "ACTIVE" && status !== "ALL" && a.status !== status)
        return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.subjectName.toLowerCase().includes(q) ||
        a.classes.some((c) => c.classroomName.toLowerCase().includes(q))
      );
    });
  }, [assignments, search, status]);

  function confirmArchive() {
    if (!toArchive) return;
    const id = toArchive.id;
    setToArchive(null);
    startTransition(async () => {
      const res = await archiveTeacherAssignmentAction(id);
      if (!res.success) {
        toast.error(res.error ?? "Gagal mengarsipkan tugas");
        return;
      }
      toast.success("Tugas diarsipkan");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tugas &amp; Materi</h1>
          <p className="text-sm text-muted-foreground">
            Semua tugas yang pernah Anda kirim. Klik “Nilai” untuk langsung
            menilai pengumpulan tugas tersebut.
          </p>
        </div>
        <Button asChild>
          <Link href="/teacher/assignments/create">
            <Plus className="mr-1.5 h-4 w-4" />
            Buat Tugas Baru
          </Link>
        </Button>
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
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="bg-card">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ACTIVE">Tugas Aktif</SelectItem>
            <SelectItem value="PUBLISHED">Published</SelectItem>
            <SelectItem value="DRAFT">Draft</SelectItem>
            <SelectItem value="ARCHIVED">Diarsipkan</SelectItem>
            <SelectItem value="ALL">Semua</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="Belum ada tugas"
          description="Tugas yang Anda buat akan tampil di sini. Klik “Buat Tugas Baru” untuk memulai."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((a) => {
            const total = a.classes.reduce((s, c) => s + c.totalStudents, 0);
            const submitted = a.classes.reduce((s, c) => s + c.submitted, 0);
            return (
              <div
                key={a.id}
                className="rounded-xl border border-border bg-card p-4"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold">{a.title}</h2>
                      <AgeTagBadge tag={getAgeTag(a.createdAt)} />
                      <Badge variant="outline" className="text-[11px]">
                        {STATUS_LABEL[a.status] ?? a.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {a.subjectName} · {a.semesterLabel} · Dikirim{" "}
                      {format(new Date(a.createdAt), "dd MMM yyyy")} · Deadline{" "}
                      {format(new Date(a.dueDate), "dd MMM yyyy, HH:mm")}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {a.classes.map((c) => (
                        <Badge key={c.classroomId} variant="secondary">
                          {c.classroomName}
                        </Badge>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <GradingTagBadge tag={getGradingTag(a.classes)} />
                      <span className="text-xs text-muted-foreground">
                        {submitted}/{total} siswa sudah mengumpulkan
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button asChild size="sm">
                      <Link href={`/teacher/submissions?assignment=${a.id}`}>
                        <ClipboardCheck className="mr-1.5 h-3.5 w-3.5" />
                        Nilai
                      </Link>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/teacher/assignments/${a.id}`}>
                        <Pencil className="mr-1.5 h-3.5 w-3.5" />
                        Ubah
                      </Link>
                    </Button>
                    {a.status !== "ARCHIVED" ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={isPending}
                        onClick={() => setToArchive(a)}
                      >
                        <Archive className="mr-1.5 h-3.5 w-3.5" />
                        Arsipkan
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(toArchive)}
        onOpenChange={(o) => !o && setToArchive(null)}
        title="Arsipkan tugas ini?"
        description={`Tugas "${toArchive?.title ?? ""}" akan disembunyikan dari siswa. Nilai yang sudah ada tetap tersimpan.`}
        confirmLabel="Ya, Arsipkan"
        onConfirm={confirmArchive}
      />
    </div>
  );
}
