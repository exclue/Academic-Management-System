"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { gradeSubmissionByTeacherAction } from "@/services/teacher-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";

export function SubmissionGraderForm({
  submissionId,
  maxScore,
  isLate,
  latePolicy,
  latePenaltyPercent,
  initialRawScore,
  initialFeedback,
  initialRevisionRequested,
}: {
  submissionId: string;
  maxScore: number;
  isLate: boolean;
  latePolicy: string;
  latePenaltyPercent: number;
  initialRawScore: number | null;
  initialFeedback: string;
  initialRevisionRequested: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [rawScore, setRawScore] = useState(
    initialRawScore !== null ? String(initialRawScore) : ""
  );
  const [feedback, setFeedback] = useState(initialFeedback);
  const [revisionRequested, setRevisionRequested] = useState(
    initialRevisionRequested
  );
  const [reason, setReason] = useState("");

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await gradeSubmissionByTeacherAction(submissionId, {
        rawScore: Number(rawScore),
        feedback,
        revisionRequested,
        reason,
      });
      if (!res.success) {
        toast.error(res.error ?? "Gagal menyimpan penilaian");
        return;
      }
      toast.success("Penilaian disimpan ke Buku Nilai dan riwayat nilai tercatat");
      router.refresh();
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {isLate && latePolicy === "ALLOW_WITH_PENALTY" ? (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800">
          Pengumpulan terlambat: sistem otomatis memotong nilai sebesar{" "}
          <strong>{latePenaltyPercent}%</strong> dari nilai mentah yang Anda
          masukkan.
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label>Nilai Mentah (Maks {maxScore})</Label>
        <Input
          type="number"
          min={0}
          max={maxScore}
          step="0.5"
          value={rawScore}
          onChange={(e) => setRawScore(e.target.value)}
          required
        />
      </div>

      <div className="space-y-1.5">
        <Label>Feedback untuk Siswa</Label>
        <Textarea
          rows={4}
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder="Catatan evaluasi, koreksi, atau apresiasi..."
        />
      </div>

      <div className="flex items-center justify-between rounded-lg border border-border p-3">
        <div>
          <p className="text-sm font-medium">Minta Revisi</p>
          <p className="text-xs text-muted-foreground">
            Siswa dapat mengirim ulang jawaban setelah diperbaiki.
          </p>
        </div>
        <Switch
          checked={revisionRequested}
          onCheckedChange={setRevisionRequested}
        />
      </div>

      {initialRawScore !== null ? (
        <div className="space-y-1.5">
          <Label>Alasan Perubahan Nilai</Label>
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Contoh: Koreksi perhitungan soal nomor 3"
          />
        </div>
      ) : null}

      <Button type="submit" className="w-full" disabled={isPending}>
        {isPending ? "Menyimpan..." : "Simpan Penilaian"}
      </Button>
    </form>
  );
}
