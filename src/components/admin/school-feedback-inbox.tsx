"use client";

import { useMemo, useState, useTransition } from "react";
import { format } from "date-fns";
import { ExternalLink, FileText, Inbox, Send, User } from "lucide-react";
import { toast } from "sonner";
import { respondSchoolReportAction } from "@/services/report-actions";
import { toProtectedFileUrl } from "@/lib/file-url";
import {
  exportSingleReportToPdf,
  exportSingleReportToWord,
} from "@/lib/export-utils";
import { REPORT_CATEGORY_LABELS } from "@/components/shared/school-report-portal";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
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
import type {
  SchoolReportCategory,
  SchoolReportStatus,
  UserRole,
} from "@/generated/prisma/client";

const STATUS_LABELS: Record<SchoolReportStatus, string> = {
  OPEN: "Menunggu",
  IN_REVIEW: "Diproses",
  RESOLVED: "Selesai",
};

export interface AdminSchoolReportRow {
  id: string;
  reporterName: string;
  reporterRole: UserRole;
  reporterIdentity: string;
  classroomName: string | null;
  category: SchoolReportCategory;
  title: string;
  description: string;
  attachmentUrl: string | null;
  attachmentName: string | null;
  status: SchoolReportStatus;
  adminResponse: string | null;
  respondedByName: string | null;
  respondedAt: string | null;
  createdAt: string;
}

export function SchoolFeedbackInbox({
  reports,
}: {
  reports: AdminSchoolReportRow[];
}) {
  const [isPending, startTransition] = useTransition();
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [draftResponses, setDraftResponses] = useState<Record<string, string>>(
    {}
  );
  const [draftStatuses, setDraftStatuses] = useState<
    Record<string, SchoolReportStatus>
  >({});
  const [confirmTarget, setConfirmTarget] =
    useState<AdminSchoolReportRow | null>(null);

  const visibleReports = useMemo(() => {
    return reports.filter((r) => {
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (categoryFilter !== "ALL" && r.category !== categoryFilter) {
        return false;
      }
      return true;
    });
  }, [reports, statusFilter, categoryFilter]);

  function executeRespond(row: AdminSchoolReportRow) {
    const nextStatus = draftStatuses[row.id] ?? row.status;
    const responseText = draftResponses[row.id] ?? row.adminResponse ?? "";

    startTransition(async () => {
      const res = await respondSchoolReportAction({
        id: row.id,
        status: nextStatus,
        adminResponse: responseText,
      });
      setConfirmTarget(null);
      if (!res.success) {
        toast.error(res.error ?? "Gagal memperbarui laporan");
        return;
      }
      toast.success("Tanggapan & status laporan diperbarui");
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Laporan Sekolah, BK &amp; Akademik
        </h1>
        <p className="text-sm text-muted-foreground">
          Laporan masuk dari siswa dan guru beserta foto bukti. Setiap laporan
          dapat diekspor satuan ke PDF atau Word.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[180px] bg-card">
            <SelectValue placeholder="Semua Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Semua Status</SelectItem>
            <SelectItem value="OPEN">Menunggu</SelectItem>
            <SelectItem value="IN_REVIEW">Diproses</SelectItem>
            <SelectItem value="RESOLVED">Selesai</SelectItem>
          </SelectContent>
        </Select>

        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-[240px] bg-card">
            <SelectValue placeholder="Semua Kategori" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Semua Kategori</SelectItem>
            {Object.entries(REPORT_CATEGORY_LABELS).map(([k, label]) => (
              <SelectItem key={k} value={k}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {visibleReports.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="Belum ada laporan masuk"
          description="Laporan dari siswa maupun guru akan tampil di sini untuk ditindaklanjuti."
        />
      ) : (
        <div className="space-y-3">
          {visibleReports.map((r) => {
            const currentStatus = draftStatuses[r.id] ?? r.status;
            const currentResponse =
              draftResponses[r.id] ?? r.adminResponse ?? "";

            return (
              <div
                key={r.id}
                className="rounded-xl border border-border bg-card p-5 space-y-3"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge value={r.status} />
                      <Badge variant="outline">
                        {REPORT_CATEGORY_LABELS[r.category]}
                      </Badge>
                      <Badge variant="secondary">
                        {r.reporterRole === "TEACHER" ? "Guru" : "Siswa"}
                      </Badge>
                      {r.classroomName ? (
                        <Badge variant="outline">{r.classroomName}</Badge>
                      ) : null}
                    </div>
                    <h3 className="text-base font-semibold">{r.title}</h3>
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <User className="h-3.5 w-3.5" />
                      {r.reporterName} ({r.reporterIdentity}) &middot;{" "}
                      {format(new Date(r.createdAt), "dd MMM yyyy, HH:mm")}
                    </p>
                  </div>

                  {/* Per-Report Export PDF / Word */}
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        void exportSingleReportToPdf({
                          id: r.id,
                          title: r.title,
                          categoryLabel: REPORT_CATEGORY_LABELS[r.category],
                          statusLabel: STATUS_LABELS[r.status] ?? r.status,
                          reporterName: r.reporterName,
                          reporterMeta: `${r.reporterRole === "TEACHER" ? "Guru" : "Siswa"} · ${r.reporterIdentity}`,
                          classroomName: r.classroomName,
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
                      <FileText className="mr-1.5 h-3.5 w-3.5" />
                      Export PDF
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        void exportSingleReportToWord({
                          id: r.id,
                          title: r.title,
                          categoryLabel: REPORT_CATEGORY_LABELS[r.category],
                          statusLabel: STATUS_LABELS[r.status] ?? r.status,
                          reporterName: r.reporterName,
                          reporterMeta: `${r.reporterRole === "TEACHER" ? "Guru" : "Siswa"} · ${r.reporterIdentity}`,
                          classroomName: r.classroomName,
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
                      <FileText className="mr-1.5 h-3.5 w-3.5" />
                      Export Word
                    </Button>
                  </div>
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
                      className="max-h-52 rounded-lg border border-border object-contain bg-muted/20"
                    />
                  </div>
                ) : null}

                <div className="flex flex-col gap-2 pt-3 border-t border-border sm:flex-row sm:items-center">
                  <Select
                    value={currentStatus}
                    onValueChange={(v) =>
                      setDraftStatuses((prev) => ({
                        ...prev,
                        [r.id]: v as SchoolReportStatus,
                      }))
                    }
                  >
                    <SelectTrigger className="w-[160px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="OPEN">Menunggu</SelectItem>
                      <SelectItem value="IN_REVIEW">Diproses</SelectItem>
                      <SelectItem value="RESOLVED">Selesai</SelectItem>
                    </SelectContent>
                  </Select>

                  <Input
                    value={currentResponse}
                    onChange={(e) =>
                      setDraftResponses((prev) => ({
                        ...prev,
                        [r.id]: e.target.value,
                      }))
                    }
                    placeholder="Tulis tanggapan sekolah / jadwal bimbingan BK..."
                    className="flex-1"
                  />

                  <Button
                    size="sm"
                    disabled={isPending}
                    onClick={() => setConfirmTarget(r)}
                  >
                    <Send className="mr-1.5 h-3.5 w-3.5" />
                    Kirim Tanggapan
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        onOpenChange={(o) => !o && setConfirmTarget(null)}
        title="Apakah kamu yakin ingin menyimpan tanggapan laporan ini?"
        description={`Pembaruan status dan balasan akan dikirim ke ${confirmTarget?.reporterName ?? "pelapor"}.`}
        confirmLabel="Ya, Simpan & Kirim"
        destructive={false}
        loading={isPending}
        onConfirm={() => {
          if (confirmTarget) executeRespond(confirmTarget);
        }}
      />
    </div>
  );
}
