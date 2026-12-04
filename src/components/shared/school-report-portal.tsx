"use client";

import { useState, useTransition } from "react";
import { format } from "date-fns";
import {
  Camera,
  ExternalLink,
  FileText,
  Loader2,
  MessageSquarePlus,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import { submitSchoolReportAction } from "@/services/report-actions";
import { toProtectedFileUrl } from "@/lib/file-url";
import {
  exportSingleReportToPdf,
  exportSingleReportToWord,
} from "@/lib/export-utils";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { SchoolReportCategory } from "@/generated/prisma/client";

export const REPORT_CATEGORY_LABELS: Record<SchoolReportCategory, string> = {
  SCHOOL_ENVIRONMENT: "Lingkungan Sekolah",
  COUNSELING_BK: "Bimbingan Konseling (Guru BK)",
  ACADEMIC_ISSUE: "Masalah Akademik / Pembelajaran",
  FACILITY: "Fasilitas & Ruangan",
  OTHER: "Lainnya",
};

const REPORT_STATUS_LABELS: Record<string, string> = {
  OPEN: "Menunggu",
  IN_REVIEW: "Diproses",
  RESOLVED: "Selesai",
};

export interface PersonalSchoolReportRow {
  id: string;
  category: SchoolReportCategory;
  title: string;
  description: string;
  attachmentUrl: string | null;
  attachmentName: string | null;
  status: string;
  adminResponse: string | null;
  respondedAt: string | null;
  createdAt: string;
}

export function SchoolReportPortal({
  portalHeading,
  portalDescription,
  reporterName,
  reporterMeta,
  classroomName,
  reports,
}: {
  portalHeading: string;
  portalDescription: string;
  reporterName: string;
  reporterMeta: string;
  classroomName?: string | null;
  reports: PersonalSchoolReportRow[];
}) {
  const [isPending, startTransition] = useTransition();
  const [category, setCategory] =
    useState<SchoolReportCategory>("SCHOOL_ENVIRONMENT");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [attachmentUrl, setAttachmentUrl] = useState("");
  const [attachmentName, setAttachmentName] = useState("");
  const [uploading, setUploading] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Foto bukti laporan harus berupa gambar (JPG, PNG, atau WEBP).");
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
        error?: string;
      };
      if (!res.ok || !data.url) {
        toast.error(data.error ?? "Gagal mengunggah foto bukti");
        return;
      }
      setAttachmentUrl(data.url);
      setAttachmentName(data.fileName ?? file.name);
      toast.success("Foto bukti laporan siap dikirim");
    } finally {
      setUploading(false);
    }
  }

  function executeSubmit() {
    startTransition(async () => {
      const res = await submitSchoolReportAction({
        category,
        title,
        description,
        attachmentUrl,
        attachmentName,
      });
      setConfirmOpen(false);
      if (!res.success) {
        toast.error(res.error ?? "Gagal mengirim laporan");
        return;
      }
      setTitle("");
      setDescription("");
      setAttachmentUrl("");
      setAttachmentName("");
      toast.success("Laporan berhasil dikirim ke pihak sekolah / BK");
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{portalHeading}</h1>
        <p className="text-sm text-muted-foreground">{portalDescription}</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2 h-fit">
          <CardHeader>
            <CardTitle className="text-base">Buat Laporan / Konseling Baru</CardTitle>
            <CardDescription>
              Wajib melampirkan foto bukti kondisi/dokumen. Maksimal 3 laporan
              per 10 menit untuk mencegah spam.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!attachmentUrl) {
                  toast.error("Wajib melampirkan foto bukti laporan terlebih dahulu.");
                  return;
                }
                setConfirmOpen(true);
              }}
              className="space-y-3.5"
            >
              <div className="space-y-1.5">
                <Label>Kategori Laporan</Label>
                <Select
                  value={category}
                  onValueChange={(v) => setCategory(v as SchoolReportCategory)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(REPORT_CATEGORY_LABELS).map(([k, label]) => (
                      <SelectItem key={k} value={k}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Judul / Topik</Label>
                <Input
                  placeholder="Contoh: Jadwal bimbingan BK / Kebersihan Lab"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label>Detail Laporan / Pesan</Label>
                <Textarea
                  rows={4}
                  placeholder="Tuliskan penjelasan lengkap..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label>Foto Bukti Laporan (Wajib)</Label>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted/30 px-3 py-3 text-xs font-medium hover:bg-muted/50 transition-colors">
                  {uploading ? (
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  ) : (
                    <Camera className="h-4 w-4 text-primary" />
                  )}
                  <span>
                    {uploading
                      ? "Mengunggah foto..."
                      : attachmentUrl
                        ? `Ganti Foto (${attachmentName})`
                        : "Pilih / Foto Bukti (JPG, PNG, WEBP)"}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                    className="sr-only"
                    onChange={handlePhotoUpload}
                    disabled={uploading || isPending}
                  />
                </label>
                {attachmentUrl ? (
                  <div className="rounded-lg border border-border bg-background p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={toProtectedFileUrl(attachmentUrl)}
                      alt="Pratinjau foto bukti laporan"
                      className="max-h-36 w-full rounded object-contain"
                    />
                  </div>
                ) : null}
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={isPending || uploading}
              >
                <Send className="mr-1.5 h-4 w-4" />
                Kirim Laporan
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="lg:col-span-3 space-y-3">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
            Riwayat Laporan Anda ({reports.length})
          </h2>

          {reports.length === 0 ? (
            <EmptyState
              icon={MessageSquarePlus}
              title="Belum ada laporan yang dikirim"
              description="Laporan mengenai lingkungan sekolah, bimbingan BK, atau masalah akademik yang Anda kirim akan muncul di sini."
            />
          ) : (
            <div className="space-y-3">
              {reports.map((r) => (
                <div
                  key={r.id}
                  className="rounded-xl border border-border bg-card p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge value={r.status} />
                      <Badge variant="outline">
                        {REPORT_CATEGORY_LABELS[r.category]}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() =>
                          void exportSingleReportToPdf({
                            id: r.id,
                            title: r.title,
                            categoryLabel: REPORT_CATEGORY_LABELS[r.category],
                            statusLabel: REPORT_STATUS_LABELS[r.status] ?? r.status,
                            reporterName,
                            reporterMeta,
                            classroomName,
                            createdAtLabel: format(
                              new Date(r.createdAt),
                              "dd MMM yyyy, HH:mm"
                            ),
                            description: r.description,
                            attachmentUrl: r.attachmentUrl,
                            attachmentName: r.attachmentName,
                            adminResponse: r.adminResponse,
                            respondedAtLabel: r.respondedAt
                              ? format(new Date(r.respondedAt), "dd MMM yyyy")
                              : null,
                          })
                        }
                      >
                        <FileText className="mr-1 h-3 w-3" />
                        PDF
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() =>
                          void exportSingleReportToWord({
                            id: r.id,
                            title: r.title,
                            categoryLabel: REPORT_CATEGORY_LABELS[r.category],
                            statusLabel: REPORT_STATUS_LABELS[r.status] ?? r.status,
                            reporterName,
                            reporterMeta,
                            classroomName,
                            createdAtLabel: format(
                              new Date(r.createdAt),
                              "dd MMM yyyy, HH:mm"
                            ),
                            description: r.description,
                            attachmentUrl: r.attachmentUrl,
                            attachmentName: r.attachmentName,
                            adminResponse: r.adminResponse,
                            respondedAtLabel: r.respondedAt
                              ? format(new Date(r.respondedAt), "dd MMM yyyy")
                              : null,
                          })
                        }
                      >
                        <FileText className="mr-1 h-3 w-3" />
                        Word
                      </Button>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-semibold text-sm">{r.title}</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {format(new Date(r.createdAt), "dd MMM yyyy, HH:mm")}
                    </p>
                  </div>

                  <p className="text-sm text-muted-foreground whitespace-pre-line">
                    {r.description}
                  </p>

                  {r.attachmentUrl ? (
                    <div className="space-y-1.5">
                      <a
                        href={toProtectedFileUrl(r.attachmentUrl, {
                          download: true,
                          name: r.attachmentName ?? "foto-bukti-laporan",
                        })}
                        download={r.attachmentName ?? "foto-bukti-laporan"}
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" />
                        {r.attachmentName ?? "Unduh Foto Bukti"}
                      </a>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={toProtectedFileUrl(r.attachmentUrl)}
                        alt={r.attachmentName ?? "Foto bukti laporan"}
                        className="max-h-44 rounded-lg border border-border object-contain bg-muted/20"
                      />
                    </div>
                  ) : null}

                  {r.adminResponse ? (
                    <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs space-y-1">
                      <p className="font-semibold text-primary">
                        Tanggapan Sekolah / BK
                        {r.respondedAt
                          ? ` (${format(new Date(r.respondedAt), "dd MMM yyyy")})`
                          : ""}
                      </p>
                      <p className="text-foreground whitespace-pre-line">
                        {r.adminResponse}
                      </p>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Apakah kamu yakin ingin mengirim laporan ini?"
        description={`Laporan "${title}" (${REPORT_CATEGORY_LABELS[category]}) beserta foto buktinya akan diteruskan ke Super Admin / pihak sekolah.`}
        confirmLabel="Ya, Kirim Laporan"
        destructive={false}
        loading={isPending}
        onConfirm={executeSubmit}
      />
    </div>
  );
}
