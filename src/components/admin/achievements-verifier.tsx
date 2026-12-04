"use client";

import { useState, useTransition } from "react";
import { format } from "date-fns";
import {
  Award,
  Check,
  CheckCircle2,
  ExternalLink,
  GraduationCap,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { verifyAchievementAction } from "@/services/admin-actions";
import { toProtectedFileUrl } from "@/lib/file-url";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";

export interface AdminAchievementRow {
  id: string;
  studentName: string;
  studentNis: string;
  classroomName: string | null;
  majorCode: string;
  title: string;
  description: string;
  category: string;
  eventName: string;
  level: string;
  achievedAt: string;
  verificationStatus: string;
  verificationNotes: string | null;
  files: { id: string; fileName: string; fileUrl: string }[];
}

export function AchievementsVerifier({
  achievements,
}: {
  achievements: AdminAchievementRow[];
}) {
  const [isPending, startTransition] = useTransition();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [confirmTarget, setConfirmTarget] = useState<{
    row: AdminAchievementRow;
    decision: "VERIFIED" | "REJECTED";
  } | null>(null);

  function executeDecision(id: string, decision: "VERIFIED" | "REJECTED") {
    startTransition(async () => {
      const res = await verifyAchievementAction(id, decision, notes[id]);
      setConfirmTarget(null);
      if (!res.success) {
        toast.error(res.error ?? "Gagal memverifikasi prestasi");
        return;
      }
      toast.success(
        decision === "VERIFIED"
          ? "Prestasi siswa diverifikasi"
          : "Prestasi ditolak"
      );
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Verifikasi Prestasi Non-Akademik
        </h1>
        <p className="text-sm text-muted-foreground">
          Periksa bukti sertifikat beserta identitas siswa dan kelas peraih
          prestasi. Prestasi terverifikasi ditandai centang hijau pada profil
          siswa.
        </p>
      </div>

      {achievements.length === 0 ? (
        <EmptyState
          icon={Award}
          title="Belum ada pengajuan prestasi"
          description="Prestasi non-akademik yang dicatat siswa akan tampil di sini untuk verifikasi."
        />
      ) : (
        <div className="space-y-3">
          {achievements.map((a) => (
            <div
              key={a.id}
              className="rounded-xl border border-border bg-card p-5 space-y-3"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge value={a.verificationStatus} />
                    <Badge variant="secondary">{a.category}</Badge>
                    <Badge variant="outline">{a.level}</Badge>
                  </div>

                  {/* Prominent Achiever Identity (Name, NIS, Classroom) */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2.5 py-1 font-semibold text-foreground">
                      <User className="h-3.5 w-3.5 text-primary" />
                      Peraih: {a.studentName} (NIS {a.studentNis})
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-primary/10 px-2.5 py-1 font-medium text-primary">
                      <GraduationCap className="h-3.5 w-3.5" />
                      Kelas: {a.classroomName ?? "Belum ada kelas"} ({a.majorCode})
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-semibold">{a.title}</h3>
                    {a.verificationStatus === "VERIFIED" ? (
                      <CheckCircle2
                        className="h-4.5 w-4.5 text-emerald-600 shrink-0"
                        aria-label="Terverifikasi"
                      />
                    ) : null}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {a.eventName} &middot;{" "}
                    {format(new Date(a.achievedAt), "dd MMM yyyy")}
                  </p>
                </div>
              </div>

              <p className="text-sm text-muted-foreground">{a.description}</p>

              {a.files.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {a.files.map((f) => (
                    <Button key={f.id} asChild variant="outline" size="sm">
                      <a
                        href={toProtectedFileUrl(f.fileUrl, {
                          download: true,
                          name: f.fileName,
                        })}
                        download={f.fileName}
                      >
                        <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                        {f.fileName}
                      </a>
                    </Button>
                  ))}
                </div>
              ) : null}

              <div className="flex flex-col gap-2 pt-2 border-t border-border sm:flex-row sm:items-center">
                <Input
                  value={notes[a.id] ?? a.verificationNotes ?? ""}
                  onChange={(e) =>
                    setNotes((n) => ({ ...n, [a.id]: e.target.value }))
                  }
                  placeholder="Catatan verifikasi sekolah (opsional)..."
                  className="flex-1"
                />
                <div className="flex gap-2 shrink-0">
                  <Button
                    size="sm"
                    disabled={isPending}
                    onClick={() =>
                      setConfirmTarget({ row: a, decision: "VERIFIED" })
                    }
                  >
                    <Check className="mr-1 h-4 w-4" />
                    Verifikasi
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={() =>
                      setConfirmTarget({ row: a, decision: "REJECTED" })
                    }
                  >
                    <X className="mr-1 h-4 w-4" />
                    Tolak
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        onOpenChange={(o) => !o && setConfirmTarget(null)}
        title={
          confirmTarget?.decision === "VERIFIED"
            ? `Apakah kamu yakin ingin memverifikasi prestasi "${confirmTarget?.row.title}"?`
            : `Apakah kamu yakin ingin menolak pengajuan prestasi "${confirmTarget?.row.title ?? ""}"?`
        }
        description={`Peraih: ${confirmTarget?.row.studentName ?? ""} (${confirmTarget?.row.classroomName ?? "Tanpa kelas"}).`}
        confirmLabel={
          confirmTarget?.decision === "VERIFIED"
            ? "Ya, Verifikasi"
            : "Ya, Tolak"
        }
        destructive={confirmTarget?.decision === "REJECTED"}
        loading={isPending}
        onConfirm={() => {
          if (!confirmTarget) return;
          executeDecision(confirmTarget.row.id, confirmTarget.decision);
        }}
      />
    </div>
  );
}
