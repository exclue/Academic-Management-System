"use client";

import { useMemo, useState, useTransition } from "react";
import * as XLSX from "xlsx";
import {
  AlertTriangle,
  ArrowDownAZ,
  Camera,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  Loader2,
  Plus,
  ScanText,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { bulkImportStudentsAction } from "@/services/admin-actions";
import { prepareImageForOcr } from "@/lib/ocr-image";
import {
  INTERNAL_EMAIL_DOMAIN,
  compareNames,
  findDraftIssues,
  parseStudentSheetRows,
  parseStudentTextDetailed,
  type ParsedStudent,
} from "@/lib/student-import-parser";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface ScannedStudentDraft {
  uid: string;
  selected: boolean;
  name: string;
  nis: string;
  nisn: string;
  email: string;
  majorCode?: string;
  gradeCode?: string;
  classroomName?: string;
}

export interface ClassroomIntegrationOption {
  id: string;
  name: string;
  majorCode: string;
  gradeCode: string;
}

/** Tahun ajaran dimulai Juli: Des 2026 -> 2026, Mar 2027 -> 2026. */
function currentSchoolStartYear(now: Date = new Date()): number {
  return now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
}

/** Angkatan = tahun masuk kelas X. Kelas XI = 1 tahun lalu, XII = 2 tahun lalu. */
const GRADE_OFFSET: Record<string, number> = { X: 0, XI: 1, XII: 2 };

function internalEmailFromNis(nis: string): string {
  const clean = nis.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
  return clean ? `${clean}@${INTERNAL_EMAIL_DOMAIN}` : "";
}

function toDrafts(list: ParsedStudent[], prefix: string): ScannedStudentDraft[] {
  const stamp = Date.now();
  return [...list]
    .sort((a, b) => compareNames(a.name, b.name))
    .map((s, i) => ({
      ...s,
      uid: `${prefix}-${stamp}-${i}`,
      selected: Boolean(s.name.trim() && s.nis.trim()),
    }));
}

export function StudentScanImportDialog({
  open,
  onOpenChange,
  classrooms,
  fixedClassroomId,
  defaultCohortYear,
  onImported,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  classrooms: ClassroomIntegrationOption[];
  fixedClassroomId?: string;
  /** Jika diisi, dipakai apa adanya. Jika kosong, dihitung dari tingkat kelas. */
  defaultCohortYear?: number;
  onImported?: (
    created: { name: string; email: string; nis: string; tempPassword: string }[]
  ) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState("photo");
  const [targetClassroomId, setTargetClassroomId] = useState<string>(
    fixedClassroomId ?? classrooms[0]?.id ?? ""
  );
  // null = ikuti saran otomatis berdasarkan tingkat kelas
  const [cohortInput, setCohortInput] = useState<string | null>(null);

  const [scanning, setScanning] = useState(false);
  const [scanStage, setScanStage] = useState("");
  const [scanProgress, setScanProgress] = useState(0);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [rawText, setRawText] = useState("");
  const [drafts, setDrafts] = useState<ScannedStudentDraft[]>([]);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);

  const activeClassroom = useMemo(
    () =>
      classrooms.find((c) => c.id === (fixedClassroomId ?? targetClassroomId)) ??
      null,
    [classrooms, fixedClassroomId, targetClassroomId]
  );

  const suggestedCohort =
    defaultCohortYear ??
    currentSchoolStartYear() -
      (GRADE_OFFSET[(activeClassroom?.gradeCode ?? "").toUpperCase()] ?? 0);
  const cohortText = cohortInput ?? String(suggestedCohort);

  const issuesByUid = useMemo(() => findDraftIssues(drafts), [drafts]);

  const validSelected = useMemo(
    () =>
      drafts.filter(
        (d) =>
          d.selected && (issuesByUid.get(d.uid)?.blocking.length ?? 0) === 0
      ),
    [drafts, issuesByUid]
  );
  const blockedCount = useMemo(
    () =>
      drafts.filter(
        (d) => d.selected && (issuesByUid.get(d.uid)?.blocking.length ?? 0) > 0
      ).length,
    [drafts, issuesByUid]
  );

  function resetAll() {
    if (previewImageUrl) URL.revokeObjectURL(previewImageUrl);
    setPreviewImageUrl(null);
    setDrafts([]);
    setRawText("");
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("File harus berupa gambar (JPG, PNG, WebP).");
      input.value = "";
      return;
    }

    if (previewImageUrl) URL.revokeObjectURL(previewImageUrl);
    setPreviewImageUrl(URL.createObjectURL(file));
    setScanning(true);
    setScanStage("Menyiapkan gambar...");
    setScanProgress(5);

    let worker: { terminate: () => Promise<unknown> } | null = null;
    try {
      // 1) perbesar, hitam-putihkan, dan hapus garis tabel
      const canvas = await prepareImageForOcr(file);

      // 2) OCR (bahasa Inggris cukup untuk nama + angka; tanpa unduh data bahasa lain)
      setScanStage("Membaca teks dari foto...");
      const { createWorker } = await import("tesseract.js");
      const w = await createWorker("eng", undefined, {
        logger: (m) => {
          if (m.status === "recognizing text" && typeof m.progress === "number") {
            setScanProgress(Math.max(10, Math.round(m.progress * 100)));
          }
        },
      });
      worker = w;
      // psm 6 = satu blok teks seragam: cocok untuk daftar/tabel baris demi baris
      await w.setParameters({
        tessedit_pageseg_mode: "6",
        preserve_interword_spaces: "1",
      } as Parameters<typeof w.setParameters>[0]);

      const {
        data: { text },
      } = await w.recognize(canvas);

      setRawText(text);
      const { students, ignoredLines } = parseStudentTextDetailed(text, {
        fromOcr: true,
      });
      setDrafts(toDrafts(students, "ocr"));

      if (students.length === 0) {
        toast.warning(
          "Belum ada siswa terdeteksi. Coba foto yang lebih lurus dan terang, atau pakai Excel / Teks."
        );
      } else {
        const noNis = students.filter((s) => !s.nis).length;
        toast.success(
          `${students.length} siswa terbaca.${
            noNis > 0 ? ` ${noNis} belum punya NIS.` : ""
          }${
            ignoredLines.length > 0
              ? ` ${ignoredLines.length} baris judul diabaikan.`
              : ""
          } Cek dulu sebelum menyimpan.`
        );
      }
    } catch {
      toast.error("Foto gagal diproses. Coba foto lain, atau pakai Excel / Teks.");
    } finally {
      try {
        await worker?.terminate();
      } catch {
        // abaikan
      }
      setScanning(false);
      setScanProgress(0);
      setScanStage("");
      input.value = "";
    }
  }

  async function handleExcelUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;

    try {
      const buf = await file.arrayBuffer();
      // raw: true -> CSV tidak mengubah "0082030313" menjadi angka 82030313
      const wb = XLSX.read(buf, { type: "array", raw: true });
      const sheet = wb.Sheets[wb.SheetNames[0]!];
      if (!sheet) {
        toast.error("File Excel kosong");
        return;
      }
      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        raw: false,
        defval: "",
        blankrows: false,
      });

      const parsed = parseStudentSheetRows(rows);
      if (parsed.length === 0) {
        toast.error(
          "Data siswa tidak terbaca. Pastikan ada kolom Nama, NIS, dan NISN."
        );
        return;
      }
      setDrafts(toDrafts(parsed, "xlsx"));
      const noNis = parsed.filter((s) => !s.nis).length;
      toast.success(
        `${parsed.length} siswa terbaca.${
          noNis > 0 ? ` ${noNis} belum punya NIS.` : ""
        }`
      );
    } catch {
      toast.error("Gagal membaca file Excel / CSV");
    } finally {
      input.value = "";
    }
  }

  function handleParseRawText() {
    const { students, ignoredLines } = parseStudentTextDetailed(rawText, {
      fromOcr: activeTab === "photo",
    });
    setDrafts(toDrafts(students, "txt"));
    if (students.length === 0) {
      toast.error("Tidak ada nama siswa yang terdeteksi.");
    } else {
      toast.success(
        `${students.length} siswa terbaca.${
          ignoredLines.length > 0
            ? ` ${ignoredLines.length} baris diabaikan.`
            : ""
        }`
      );
    }
  }

  function downloadExcelTemplate() {
    const ws = XLSX.utils.json_to_sheet([
      {
        name: "Ahmad Fauzi",
        nis: "12677",
        nisn: "0081234561",
        classroomName: activeClassroom?.name ?? "X RPL 1",
      },
      {
        name: "Budi Santoso",
        nis: "12678",
        nisn: "0081234562",
        classroomName: activeClassroom?.name ?? "X RPL 1",
      },
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "DataSiswa");
    XLSX.writeFile(wb, "template-data-siswa-ams.xlsx");
  }

  function addBlankDraft() {
    setDrafts((prev) => [
      ...prev,
      {
        uid: `manual-${Date.now()}-${prev.length}`,
        selected: true,
        name: "",
        nis: "",
        nisn: "",
        email: "",
      },
    ]);
  }

  function updateDraft(uid: string, patch: Partial<ScannedStudentDraft>) {
    setDrafts((prev) =>
      prev.map((d) => (d.uid === uid ? { ...d, ...patch } : d))
    );
  }

  /** Ubah NIS; email internal (@nis.ams.local) ikut disesuaikan. */
  function handleNisChange(row: ScannedStudentDraft, value: string) {
    const patch: Partial<ScannedStudentDraft> = { nis: value };
    if (!row.email.trim() || row.email.endsWith(`@${INTERNAL_EMAIL_DOMAIN}`)) {
      patch.email = internalEmailFromNis(value);
    }
    updateDraft(row.uid, patch);
  }

  function sortDraftsAZ() {
    setDrafts((prev) =>
      [...prev].sort((a, b) => compareNames(a.name, b.name))
    );
  }

  function handleConfirmImport() {
    if (!activeClassroom) {
      toast.error("Pilih kelas tujuan terlebih dahulu.");
      return;
    }
    if (validSelected.length === 0) {
      toast.error("Minimal satu baris siswa valid harus dicentang.");
      return;
    }
    const cohortYear = Number(cohortText);
    if (!Number.isInteger(cohortYear) || cohortYear < 2000 || cohortYear > 2100) {
      toast.error("Angkatan tidak valid (contoh: 2024).");
      return;
    }

    startTransition(async () => {
      const res = await bulkImportStudentsAction(
        validSelected.map((d) => ({
          name: d.name.trim(),
          email: d.email.trim(),
          nis: d.nis.trim(),
          nisn: d.nisn.trim() || undefined,
          // di halaman kelas, semua siswa masuk ke kelas itu
          classroomName: fixedClassroomId
            ? activeClassroom.name
            : (d.classroomName ?? activeClassroom.name),
          majorCode: d.majorCode ?? activeClassroom.majorCode,
          gradeCode: d.gradeCode ?? activeClassroom.gradeCode,
          cohortYear,
        })),
        { defaultClassroomId: activeClassroom.id }
      );

      setConfirmSaveOpen(false);

      if (!res.success || !res.data) {
        toast.error(res.error ?? "Gagal menyimpan data siswa");
        return;
      }

      if (res.data.created.length > 0) {
        onImported?.(res.data.created);
      }

      toast.success(
        `${res.data.created.length} siswa ditambahkan ke ${activeClassroom.name}${
          res.data.skipped.length > 0
            ? `, ${res.data.skipped.length} dilewati (duplikat/tidak valid)`
            : ""
        }.`
      );
      if (res.data.created.length > 0) {
        resetAll();
        onOpenChange(false);
      }
    });
  }

  const dropzoneClass =
    "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border bg-muted/20 px-4 py-8 text-center transition-colors hover:border-primary/60 hover:bg-muted/40 has-[:focus-visible]:border-primary has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60";
  const fieldClass = "h-10 text-base sm:text-sm";
  const mobileLabel = "mb-1 block text-xs text-muted-foreground sm:hidden";

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex max-h-[92dvh] w-[calc(100%-1rem)] max-w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl lg:max-w-4xl">
          <DialogHeader className="border-b border-border px-4 py-4 pr-12 sm:px-6">
            <DialogTitle className="flex items-center gap-2 text-lg">
              <ScanText className="h-5 w-5 text-primary" />
              Impor data siswa
            </DialogTitle>
            <DialogDescription className="text-sm">
              Dari foto, Excel, atau teks. Cek hasilnya sebelum disimpan.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 space-y-6 overflow-y-auto px-4 py-5 sm:px-6">
            {/* Tujuan */}
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
              <div className="space-y-1.5">
                <Label className="text-sm">Kelas tujuan</Label>
                {fixedClassroomId && activeClassroom ? (
                  <div className="flex h-10 items-center rounded-lg border border-input bg-muted/40 px-3 text-sm">
                    {activeClassroom.name} · {activeClassroom.majorCode} ·
                    Tingkat {activeClassroom.gradeCode}
                  </div>
                ) : (
                  <Select
                    value={targetClassroomId}
                    onValueChange={setTargetClassroomId}
                  >
                    <SelectTrigger className="h-10 w-full bg-background text-sm">
                      <SelectValue placeholder="Pilih kelas" />
                    </SelectTrigger>
                    <SelectContent>
                      {classrooms.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name} · {c.majorCode} · Tingkat {c.gradeCode}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm">Angkatan</Label>
                <Input
                  type="number"
                  inputMode="numeric"
                  className={fieldClass}
                  value={cohortText}
                  onChange={(e) => setCohortInput(e.target.value)}
                />
              </div>
            </div>

            {/* Sumber data */}
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="grid h-11 w-full grid-cols-3">
                <TabsTrigger value="photo" className="gap-2 text-sm">
                  <Camera className="h-4 w-4" />
                  Foto
                </TabsTrigger>
                <TabsTrigger value="excel" className="gap-2 text-sm">
                  <FileSpreadsheet className="h-4 w-4" />
                  Excel
                </TabsTrigger>
                <TabsTrigger value="text" className="gap-2 text-sm">
                  <ClipboardPaste className="h-4 w-4" />
                  Teks
                </TabsTrigger>
              </TabsList>

              <TabsContent value="photo" className="mt-4 space-y-4">
                {scanning ? (
                  <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-6">
                    <div className="flex items-center gap-2 text-sm font-medium text-primary">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {scanStage || "Memproses..."}
                      <span className="ml-auto tabular-nums">
                        {scanProgress}%
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary transition-[width] duration-300"
                        style={{ width: `${scanProgress}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <label className={dropzoneClass}>
                    <Camera className="h-9 w-9 text-primary" />
                    <span className="text-base font-medium">
                      {previewImageUrl ? "Ganti foto" : "Pilih atau ambil foto"}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      JPG, PNG, WebP. Foto lurus, terang, satu tabel.
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={handlePhotoUpload}
                      disabled={scanning || isPending}
                    />
                  </label>
                )}

                {previewImageUrl && !scanning ? (
                  <div className="space-y-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewImageUrl}
                      alt="Foto yang dipindai"
                      className="max-h-56 w-full rounded-lg border border-border bg-muted/20 object-contain"
                    />
                    <details className="rounded-lg border border-border">
                      <summary className="cursor-pointer px-3 py-2.5 text-sm font-medium">
                        Teks hasil baca (bisa dikoreksi)
                      </summary>
                      <div className="space-y-2 border-t border-border p-3">
                        <Textarea
                          rows={6}
                          value={rawText}
                          onChange={(e) => setRawText(e.target.value)}
                          className="font-mono text-sm"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          className="h-10"
                          onClick={handleParseRawText}
                          disabled={!rawText.trim()}
                        >
                          <Sparkles className="mr-2 h-4 w-4" />
                          Baca ulang
                        </Button>
                      </div>
                    </details>
                  </div>
                ) : null}
              </TabsContent>

              <TabsContent value="excel" className="mt-4 space-y-4">
                <label className={dropzoneClass}>
                  <Upload className="h-9 w-9 text-primary" />
                  <span className="text-base font-medium">
                    Pilih file Excel atau CSV
                  </span>
                  <span className="text-sm text-muted-foreground">
                    Kolom: Nama, NIS, NISN. Header dikenali otomatis.
                  </span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="sr-only"
                    onChange={handleExcelUpload}
                    disabled={isPending}
                  />
                </label>
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 w-full sm:w-auto"
                  onClick={downloadExcelTemplate}
                >
                  <Download className="mr-2 h-4 w-4" />
                  Unduh template
                </Button>
              </TabsContent>

              <TabsContent value="text" className="mt-4 space-y-3">
                <Textarea
                  rows={7}
                  className="text-base sm:text-sm"
                  placeholder={`1. Ahmad Fauzi - 12677\n2. Budi Santoso 0081234562 12678\n12679 - Citra Lestari`}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                />
                <Button
                  type="button"
                  className="h-10 w-full sm:w-auto"
                  onClick={handleParseRawText}
                  disabled={!rawText.trim()}
                >
                  <Sparkles className="mr-2 h-4 w-4" />
                  Baca dan urutkan A–Z
                </Button>
              </TabsContent>
            </Tabs>

            {/* Hasil */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h3 className="text-base font-semibold">
                    Hasil{drafts.length > 0 ? ` (${drafts.length})` : ""}
                  </h3>
                  {drafts.length > 0 ? (
                    <span className="text-sm text-muted-foreground">
                      {validSelected.length} siap
                      {blockedCount > 0 ? (
                        <span className="text-destructive">
                          {" "}
                          · {blockedCount} perlu diperbaiki
                        </span>
                      ) : null}
                    </span>
                  ) : null}
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9"
                    onClick={sortDraftsAZ}
                    disabled={drafts.length < 2}
                  >
                    <ArrowDownAZ className="mr-1.5 h-4 w-4" />
                    A–Z
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9"
                    onClick={addBlankDraft}
                  >
                    <Plus className="mr-1.5 h-4 w-4" />
                    Baris
                  </Button>
                </div>
              </div>

              {drafts.length === 0 ? (
                <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-4 py-10 text-center">
                  <ScanText className="h-8 w-8 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">
                    Belum ada data. Pilih foto, file, atau tempel teks di atas.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2 px-1">
                    <Checkbox
                      aria-label="Pilih semua"
                      checked={drafts.every((d) => d.selected)}
                      onCheckedChange={(c) =>
                        setDrafts((prev) =>
                          prev.map((d) => ({ ...d, selected: Boolean(c) }))
                        )
                      }
                    />
                    <span className="text-sm text-muted-foreground">
                      Pilih semua
                    </span>
                  </div>

                  <div className="hidden grid-cols-12 gap-2 px-3 text-xs text-muted-foreground sm:grid">
                    <span className="col-span-1">Absen</span>
                    <span className="col-span-5">Nama lengkap</span>
                    <span className="col-span-3">NIS</span>
                    <span className="col-span-2">NISN</span>
                    <span className="col-span-1" />
                  </div>

                  <ul className="space-y-2">
                    {drafts.map((row, idx) => {
                      const issue = issuesByUid.get(row.uid);
                      const blocking =
                        row.selected ? (issue?.blocking ?? []) : [];
                      const warnings = issue?.warnings ?? [];
                      const customEmail =
                        row.email.trim() !== "" &&
                        !row.email.endsWith(`@${INTERNAL_EMAIL_DOMAIN}`);
                      return (
                        <li
                          key={row.uid}
                          className={cn(
                            "grid grid-cols-2 gap-x-2 gap-y-2 rounded-xl border p-3 sm:grid-cols-12 sm:items-start",
                            blocking.length > 0
                              ? "border-destructive/40 bg-destructive/5"
                              : "border-border",
                            !row.selected && "opacity-60"
                          )}
                        >
                          <div className="col-span-2 flex items-center justify-between sm:col-span-1 sm:justify-start sm:pt-2.5">
                            <div className="flex items-center gap-2">
                              <Checkbox
                                aria-label={`Pilih baris ${idx + 1}`}
                                checked={row.selected}
                                onCheckedChange={(c) =>
                                  updateDraft(row.uid, { selected: Boolean(c) })
                                }
                              />
                              <span className="font-mono text-sm text-muted-foreground">
                                {String(idx + 1).padStart(2, "0")}
                              </span>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-9 w-9 text-destructive sm:hidden"
                              aria-label="Hapus baris"
                              onClick={() =>
                                setDrafts((prev) =>
                                  prev.filter((d) => d.uid !== row.uid)
                                )
                              }
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>

                          <div className="col-span-2 sm:col-span-5">
                            <span className={mobileLabel}>Nama lengkap</span>
                            <Input
                              className={fieldClass}
                              placeholder="Nama lengkap"
                              aria-label="Nama lengkap"
                              value={row.name}
                              onChange={(e) =>
                                updateDraft(row.uid, { name: e.target.value })
                              }
                            />
                          </div>

                          <div className="col-span-1 sm:col-span-3">
                            <span className={mobileLabel}>NIS</span>
                            <Input
                              className={cn(fieldClass, "font-mono")}
                              placeholder="NIS"
                              aria-label="NIS"
                              inputMode="numeric"
                              value={row.nis}
                              onChange={(e) =>
                                handleNisChange(row, e.target.value)
                              }
                            />
                          </div>

                          <div className="col-span-1 sm:col-span-2">
                            <span className={mobileLabel}>NISN</span>
                            <Input
                              className={cn(fieldClass, "font-mono")}
                              placeholder="Opsional"
                              aria-label="NISN"
                              inputMode="numeric"
                              value={row.nisn}
                              onChange={(e) =>
                                updateDraft(row.uid, { nisn: e.target.value })
                              }
                            />
                          </div>

                          <div className="hidden sm:col-span-1 sm:flex sm:justify-end">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-10 w-10 text-destructive"
                              aria-label="Hapus baris"
                              onClick={() =>
                                setDrafts((prev) =>
                                  prev.filter((d) => d.uid !== row.uid)
                                )
                              }
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>

                          {customEmail ? (
                            <div className="col-span-2 sm:col-span-11 sm:col-start-2">
                              <span className={mobileLabel}>Email</span>
                              <Input
                                className={fieldClass}
                                type="email"
                                placeholder="Email"
                                aria-label="Email"
                                value={row.email}
                                onChange={(e) =>
                                  updateDraft(row.uid, { email: e.target.value })
                                }
                              />
                            </div>
                          ) : null}

                          {blocking.length > 0 || warnings.length > 0 ? (
                            <p
                              className={cn(
                                "col-span-2 flex items-center gap-1.5 text-sm sm:col-span-11 sm:col-start-2",
                                blocking.length > 0
                                  ? "text-destructive"
                                  : "text-amber-600"
                              )}
                            >
                              <AlertTriangle className="h-4 w-4 shrink-0" />
                              {[...blocking, ...warnings].join(", ")}
                            </p>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </section>
          </div>

          <DialogFooter className="mx-0 mb-0 flex-col-reverse gap-2 rounded-none border-t border-border bg-popover px-4 py-3 sm:flex-row sm:justify-end sm:px-6">
            <Button
              type="button"
              variant="outline"
              className="h-10"
              onClick={() => onOpenChange(false)}
            >
              Tutup
            </Button>
            <Button
              type="button"
              className="h-10"
              disabled={isPending || validSelected.length === 0 || !activeClassroom}
              onClick={() => setConfirmSaveOpen(true)}
            >
              Simpan {validSelected.length} siswa
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmSaveOpen}
        onOpenChange={setConfirmSaveOpen}
        title={`Simpan ${validSelected.length} siswa?`}
        description={`Akun dibuat dan siswa masuk ke ${activeClassroom?.name ?? "kelas"} (${activeClassroom?.majorCode ?? ""}), angkatan ${cohortText}.`}
        confirmLabel="Ya, simpan"
        destructive={false}
        loading={isPending}
        onConfirm={handleConfirmImport}
      />
    </>
  );
}
