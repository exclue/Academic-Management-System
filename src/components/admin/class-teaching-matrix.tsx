"use client";

import { useMemo, useState, useTransition } from "react";
import { Copy, GraduationCap, Save } from "lucide-react";
import { toast } from "sonner";
import { saveClassTeachingAction } from "@/services/admin-actions";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface Subj {
  id: string;
  code: string;
  name: string;
}
interface Teacher {
  id: string;
  name: string;
}
export interface SiblingClass {
  id: string;
  name: string;
}
export interface TeachingRow {
  classroomId: string;
  subjectId: string;
  teacherId: string;
}

const NONE = "NONE";

/**
 * Atur guru semua mapel satu kelas dalam satu layar:
 * pilih guru per mapel, bisa salin dari kelas lain, simpan sekali.
 */
export function ClassTeachingMatrix({
  classroomId,
  classroomName,
  subjects,
  teachers,
  current,
  siblings,
  siblingTeachings,
}: {
  classroomId: string;
  classroomName: string;
  subjects: Subj[];
  teachers: Teacher[];
  /** subjectId -> teacherId (penugasan saat ini di kelas ini) */
  current: Record<string, string>;
  siblings: SiblingClass[];
  siblingTeachings: TeachingRow[];
}) {
  const [isPending, startTransition] = useTransition();
  const [picked, setPicked] = useState<Record<string, string>>(current);
  const [alsoApply, setAlsoApply] = useState<Set<string>>(new Set());

  const teacherName = useMemo(
    () => new Map(teachers.map((t) => [t.id, t.name])),
    [teachers]
  );

  const dirtyRows = useMemo(
    () =>
      subjects
        .filter((s) => (picked[s.id] ?? "") !== (current[s.id] ?? ""))
        .map((s) => ({ subjectId: s.id, teacherId: picked[s.id] || null })),
    [subjects, picked, current]
  );
  const filled = subjects.filter((s) => picked[s.id]).length;

  function setTeacher(subjectId: string, teacherId: string) {
    setPicked((p) => {
      const next = { ...p };
      if (teacherId) next[subjectId] = teacherId;
      else delete next[subjectId];
      return next;
    });
  }

  function copyFrom(siblingId: string) {
    const rows = siblingTeachings.filter((t) => t.classroomId === siblingId);
    if (rows.length === 0) {
      toast.error("Kelas itu belum punya penugasan guru.");
      return;
    }
    setPicked((p) => {
      const next = { ...p };
      for (const r of rows) {
        if (subjects.some((s) => s.id === r.subjectId)) {
          next[r.subjectId] = r.teacherId;
        }
      }
      return next;
    });
    toast.success("Disalin. Periksa lalu klik Simpan.");
  }

  function save() {
    startTransition(async () => {
      const res = await saveClassTeachingAction({
        classroomId,
        rows: dirtyRows,
        alsoApplyToClassroomIds: [...alsoApply],
      });
      if (!res.success) {
        toast.error(res.error ?? "Gagal menyimpan guru pengajar");
        return;
      }
      setAlsoApply(new Set());
      toast.success(
        `Tersimpan: ${res.data?.changed ?? 0} mapel di ${res.data?.classes ?? 1} kelas.`
      );
    });
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-primary" />
            <h2 className="text-base font-semibold">
              Guru pengajar {classroomName}
            </h2>
          </div>
          <p className="text-sm text-muted-foreground">
            {filled} dari {subjects.length} mapel sudah ada gurunya. Pilih guru
            tiap mapel, lalu simpan sekali.
          </p>
        </div>

        {siblings.length > 0 ? (
          <Select value="" onValueChange={(v) => v && copyFrom(v)}>
            <SelectTrigger className="h-10 w-full sm:w-56">
              <span className="flex items-center gap-2 text-sm">
                <Copy className="h-4 w-4" />
                Salin dari kelas lain
              </span>
            </SelectTrigger>
            <SelectContent>
              {siblings.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </div>

      {subjects.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Belum ada mata pelajaran aktif untuk jurusan ini.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
          {subjects.map((s) => {
            const dirty = (picked[s.id] ?? "") !== (current[s.id] ?? "");
            return (
              <li
                key={s.id}
                className={cn(
                  "flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4",
                  dirty && "bg-primary/5"
                )}
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">{s.name}</p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {s.code}
                  </p>
                </div>
                <Select
                  value={picked[s.id] ?? NONE}
                  onValueChange={(v) => setTeacher(s.id, v === NONE ? "" : v)}
                >
                  <SelectTrigger
                    className={cn(
                      "h-11 w-full sm:w-72",
                      !picked[s.id] && "text-muted-foreground"
                    )}
                  >
                    <SelectValue>
                      {(v: string | null) =>
                        v && v !== NONE
                          ? (teacherName.get(v) ?? "Guru")
                          : "Belum ada guru"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Belum ada guru</SelectItem>
                    {teachers.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </li>
            );
          })}
        </ul>
      )}

      {siblings.length > 0 && dirtyRows.length > 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-border p-3">
          <p className="text-sm font-medium">
            Terapkan juga ke kelas paralel (opsional)
          </p>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
            {siblings.map((c) => (
              <label
                key={c.id}
                className="flex cursor-pointer items-center gap-2 text-sm"
              >
                <Checkbox
                  checked={alsoApply.has(c.id)}
                  onCheckedChange={(on) =>
                    setAlsoApply((prev) => {
                      const next = new Set(prev);
                      if (on) next.add(c.id);
                      else next.delete(c.id);
                      return next;
                    })
                  }
                />
                {c.name}
              </label>
            ))}
          </div>
        </div>
      ) : null}

      <div className="sticky bottom-3 z-10 mt-4 flex items-center justify-between gap-3 rounded-xl border border-border bg-popover p-3 shadow-lg">
        <span className="text-sm text-muted-foreground">
          {dirtyRows.length > 0
            ? `${dirtyRows.length} perubahan belum disimpan`
            : "Belum ada perubahan"}
        </span>
        <Button
          className="h-11 sm:h-9"
          disabled={isPending || dirtyRows.length === 0}
          onClick={save}
        >
          <Save className="mr-1.5 h-4 w-4" />
          {isPending ? "Menyimpan..." : "Simpan"}
        </Button>
      </div>
    </section>
  );
}
