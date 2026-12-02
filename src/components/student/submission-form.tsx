"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { submitAssignmentByStudentAction } from "@/services/student-actions";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function StudentSubmissionForm({
  assignmentId,
  submissionType,
  initialTextAnswer,
  lockedReason,
}: {
  assignmentId: string;
  submissionType: "BOTH" | "FILE_ONLY" | "TEXT_ONLY";
  initialTextAnswer: string;
  lockedReason: string | null;
  blobUploadEnabled?: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [uploading, setUploading] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);

  const [textAnswer, setTextAnswer] = useState(initialTextAnswer);
  const [fileUrl, setFileUrl] = useState("");
  const [fileName, setFileName] = useState("");
  const [mimeType, setMimeType] = useState("");
  const [fileSize, setFileSize] = useState(0);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 15 * 1024 * 1024) {
      toast.error("Ukuran file maksimal 15 MB.");
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = (await res.json()) as {
        url?: string;
        fileName?: string;
        mimeType?: string;
        fileSize?: number;
        error?: string;
      };
      if (!res.ok || !data.url) {
        toast.error(data.error ?? "Unggahan gagal");
        return;
      }
      setFileUrl(data.url);
      setFileName(data.fileName ?? file.name);
      setMimeType(data.mimeType ?? file.type);
      setFileSize(data.fileSize ?? file.size);
      toast.success("File jawaban siap dikirim");
    } finally {
      setUploading(false);
    }
  }

  function submitWork(isDraft: boolean) {
    startTransition(async () => {
      const res = await submitAssignmentByStudentAction(assignmentId, {
        textAnswer,
        fileUrl,
        fileName,
        mimeType,
        fileSize,
        isDraft,
      });
      if (!res.success) {
        toast.error(res.error ?? "Gagal mengirim tugas");
        return;
      }
      toast.success(
        isDraft
          ? "Draf pengerjaan disimpan (In Progress)"
          : "Tugas berhasil dikumpulkan!"
      );
      setFileUrl("");
      setFileName("");
      router.refresh();
    });
  }

  if (lockedReason) {
    return (
      <div className="rounded-lg border border-border bg-secondary/50 p-4 text-sm text-muted-foreground">
        {lockedReason}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {submissionType !== "FILE_ONLY" ? (
        <div className="space-y-1.5">
          <Label>Jawaban Teks</Label>
          <Textarea
            rows={6}
            value={textAnswer}
            onChange={(e) => setTextAnswer(e.target.value)}
            placeholder="Tuliskan jawaban atau penjelasan pekerjaan Anda di sini..."
          />
        </div>
      ) : null}

      {submissionType !== "TEXT_ONLY" ? (
        <div className="space-y-2">
          <Label>
            Unggah File Jawaban (PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, JPG,
            JPEG, PNG — maks 15 MB) atau Tautan
          </Label>
          <Input
            type="url"
            value={fileUrl}
            onChange={(e) => {
              setFileUrl(e.target.value);
              if (!fileName) setFileName("Lampiran Tautan");
            }}
            placeholder="https://... (atau unggah file di bawah jika storage aktif)"
          />
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-secondary px-3 py-1.5 text-xs font-medium hover:bg-secondary/80">
            {uploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Upload className="h-3.5 w-3.5" />
            )}
            <span>{uploading ? "Mengunggah..." : "Pilih File dari Perangkat"}</span>
            <input
              type="file"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png"
              className="sr-only"
              onChange={handleFileChange}
              disabled={uploading}
            />
          </label>
          {fileName && fileUrl ? (
            <p className="text-xs text-primary">Terlampir: {fileName}</p>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2 pt-2">
        <Button
          type="button"
          variant="outline"
          disabled={isPending || uploading}
          onClick={() => submitWork(true)}
        >
          Simpan Progres (In Progress)
        </Button>
        <Button
          type="button"
          disabled={isPending || uploading}
          onClick={() => setConfirmSubmitOpen(true)}
        >
          {isPending ? "Mengirim..." : "Kumpulkan Tugas"}
        </Button>
      </div>

      <ConfirmDialog
        open={confirmSubmitOpen}
        onOpenChange={setConfirmSubmitOpen}
        title="Apakah kamu yakin ingin mengumpulkan tugas ini sekarang?"
        description="Waktu pengumpulan akan dicatat oleh sistem. Pastikan jawaban dan lampiran Anda sudah benar."
        confirmLabel="Ya, Kumpulkan Tugas"
        destructive={false}
        loading={isPending}
        onConfirm={() => {
          setConfirmSubmitOpen(false);
          submitWork(false);
        }}
      />
    </div>
  );
}
