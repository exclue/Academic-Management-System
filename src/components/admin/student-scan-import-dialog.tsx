"use client";

import { useMemo, useState, useTransition } from "react";
import * as XLSX from "xlsx";
import {
  Camera,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  Loader2,
  Plus,
  ScanText,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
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
      toast.error("File harus berupa gambar (JPG, PNG, atau WebP).");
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
      setScanStage("Membaca teks dari foto (OCR)...");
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
          "Teks terbaca tetapi belum ada baris siswa terdeteksi. Coba foto yang lebih lurus & terang, atau pakai tab Excel / Tempel Teks."
        );
      } else {
        const noNis = students.filter((s) => !s.nis).length;
        toast.success(
          `${students.length} siswa terbaca (diurutkan A–Z).${
            noNis > 0 ? ` ${noNis} baris belum punya NIS, lengkapi dulu.` : ""
          }${
            ignoredLines.length > 0
              ? ` ${ignoredLines.length} baris judul/noise diabaikan.`
              : ""
          } Periksa nama & angka sebelum menyimpan.`
        );
      }
    } catch {
      toast.error(
        "Gagal memproses foto. Pastikan gambar jelas, atau gunakan tab Excel / Tempel Teks."
      );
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
          "Tidak ada data siswa terbaca. Pastikan ada kolom Nama (boleh 'NAMA SISWA'), NIS, dan NISN."
        );
        return;
      }
      setDrafts(toDrafts(parsed, "xlsx"));
      const noNis = parsed.filter((s) => !s.nis).length;
      toast.success(
        `${parsed.length} data siswa dibaca dari file dan diurutkan A–Z.${
          noNis > 0 ? ` ${noNis} baris belum punya NIS, lengkapi dulu.` : ""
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
      toast.error("Tidak ada baris nama siswa yang terdeteksi dari teks.");
    } else {
      toast.success(
        `${students.length} baris siswa terbaca & diurutkan A–Z.${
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
        `Selesai: ${res.data.created.length} siswa ditambahkan ke ${activeClassroom.name}${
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

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ScanText className="h-5 w-5 text-primary" />
              Scan Foto / Impor Otomatis Data Siswa
            </DialogTitle>
            <DialogDescription>
              Foto atau unggah daftar absen siswa (JPG/PNG), file Excel/CSV,
              atau tempel daftar teks. Sistem akan membaca data secara otomatis,
              mengurutkan A–Z sesuai absen, dan langsung memasukkannya ke kelas
              (jurusan &amp; tingkat otomatis mengikuti kelas).
            </DialogDescription>
          </DialogHeader>

          {/* Target Classroom & Cohort Year */}
          <div className="grid gap-3 rounded-lg border border-border bg-muted/30 p-3 sm:grid-cols-3">
            <div className="space-y-1 sm:col-span-2">
              <Label>Kelas Tujuan (Otomatis Jurusan &amp; Tingkat)</Label>
              {fixedClassroomId && activeClassroom ? (
                <Input
                  value={`${activeClassroom.name} — ${activeClassroom.majorCode} (Tingkat ${activeClassroom.gradeCode})`}
                  disabled
                />
              ) : (
                <Select
                  value={targetClassroomId}
                  onValueChange={setTargetClassroomId}
                >
                  <SelectTrigger className="bg-background">
                    <SelectValue placeholder="Pilih kelas tujuan" />
                  </SelectTrigger>
                  <SelectContent>
                    {classrooms.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name} — {c.majorCode} (Tingkat {c.gradeCode})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="space-y-1">
              <Label>Angkatan (tahun masuk kelas X)</Label>
              <Input
                type="number"
                value={cohortText}
                onChange={(e) => setCohortInput(e.target.value)}
              />
            </div>
          </div>

          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="photo" className="gap-1.5">
                <Camera className="h-3.5 w-3.5" />
                Scan Foto / Gambar
              </TabsTrigger>
              <TabsTrigger value="excel" className="gap-1.5">
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Excel / CSV
              </TabsTrigger>
              <TabsTrigger value="text" className="gap-1.5">
                <ClipboardPaste className="h-3.5 w-3.5" />
                Tempel Teks
              </TabsTrigger>
            </TabsList>

            <TabsContent value="photo" className="mt-3 space-y-3">
              <div className="flex flex-col gap-3 rounded-lg border border-dashed border-border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium">
                      Unggah Foto Daftar Siswa / Kertas Absen
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Mendukung JPG, PNG, WebP. Kolom yang dikenali: No, Nama,
                      NISN (10 digit), NIS. Foto sebaiknya lurus, terang, dan
                      satu tabel per foto.
                    </p>
                  </div>
                  <Input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    disabled={scanning || isPending}
                    className="max-w-xs cursor-pointer"
                  />
                </div>

                {scanning && (
                  <div className="flex items-center gap-2 text-xs text-primary font-medium">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {scanStage} {scanProgress}%
                  </div>
                )}

                {previewImageUrl && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewImageUrl}
                      alt="Pratinjau foto scan siswa"
                      className="max-h-48 w-full rounded-md border border-border object-contain bg-muted/20"
                    />
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        Hasil Teks OCR (dapat dikoreksi lalu klik Parse Ulang)
                      </Label>
                      <Textarea
                        rows={5}
                        value={rawText}
                        onChange={(e) => setRawText(e.target.value)}
                        className="font-mono text-xs"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleParseRawText}
                        disabled={!rawText.trim()}
                      >
                        <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                        Parse Ulang Teks
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="excel" className="mt-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-4">
                <div className="space-y-1">
                  <p className="text-sm font-medium">
                    Unggah File Excel / CSV Siswa
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Header dikenali otomatis (contoh: NAMA SISWA, NISN, NIS).
                    Siswa login menggunakan NIS; `email` bersifat opsional.
                    NISN yang kehilangan angka 0 di depan otomatis dilengkapi
                    menjadi 10 digit.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  onClick={downloadExcelTemplate}
                >
                  <Download className="mr-1.5 h-4 w-4" />
                  Unduh Template
                </Button>
              </div>
              <Input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleExcelUpload}
                disabled={isPending}
              />
            </TabsContent>

            <TabsContent value="text" className="mt-3 space-y-3">
              <div className="space-y-2">
                <Label>
                  Tempel Daftar Siswa (satu siswa per baris). Bisa langsung
                  salin dari Excel (kolom No, Nama, NISN, NIS), WhatsApp, atau
                  Word.
                </Label>
                <Textarea
                  rows={5}
                  placeholder={`Contoh:\n1. Ahmad Fauzi - 12677\n2. Budi Santoso 0081234562 12678\n12679 - Citra Lestari`}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                />
                <Button
                  type="button"
                  size="sm"
                  onClick={handleParseRawText}
                  disabled={!rawText.trim()}
                >
                  <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                  Baca &amp; Urutkan A–Z
                </Button>
              </div>
            </TabsContent>
          </Tabs>

          {/* Editable Review Table */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">
                Pratinjau Data Siswa Terbaca ({validSelected.length} siap
                disimpan · Urut Absen A–Z)
                {blockedCount > 0 && (
                  <span className="ml-1 font-normal text-destructive">
                    · {blockedCount} perlu diperbaiki
                  </span>
                )}
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={sortDraftsAZ}
                  disabled={drafts.length < 2}
                >
                  Urutkan A–Z
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addBlankDraft}
                >
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  Tambah Baris
                </Button>
              </div>
            </div>

            {drafts.length === 0 ? (
              <p className="rounded-lg border border-border p-4 text-center text-xs text-muted-foreground">
                Belum ada data terbaca. Unggah foto, file Excel, atau tempel teks
                di atas untuk mulai memindai.
              </p>
            ) : (
              <div className="max-h-64 overflow-auto rounded-lg border border-border">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-muted/80 backdrop-blur">
                    <tr className="border-b border-border text-left">
                      <th className="p-2 w-8"></th>
                      <th className="p-2 w-12">Absen</th>
                      <th className="p-2">Nama Lengkap</th>
                      <th className="p-2 w-32">NIS</th>
                      <th className="p-2 w-32">NISN</th>
                      <th className="p-2">Email</th>
                      <th className="p-2 w-32">Status</th>
                      <th className="p-2 w-8"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {drafts.map((row, idx) => {
                      const issue = issuesByUid.get(row.uid);
                      const blocking = issue?.blocking ?? [];
                      const warnings = issue?.warnings ?? [];
                      return (
                        <tr
                          key={row.uid}
                          className={
                            row.selected && blocking.length > 0
                              ? "bg-destructive/5"
                              : undefined
                          }
                        >
                          <td className="p-2">
                            <Checkbox
                              checked={row.selected}
                              onCheckedChange={(c) =>
                                updateDraft(row.uid, { selected: Boolean(c) })
                              }
                            />
                          </td>
                          <td className="p-2 font-mono text-muted-foreground">
                            {String(idx + 1).padStart(2, "0")}
                          </td>
                          <td className="p-1.5">
                            <Input
                              className="h-8 text-xs"
                              value={row.name}
                              onChange={(e) =>
                                updateDraft(row.uid, { name: e.target.value })
                              }
                            />
                          </td>
                          <td className="p-1.5">
                            <Input
                              className="h-8 text-xs font-mono"
                              value={row.nis}
                              onChange={(e) =>
                                handleNisChange(row, e.target.value)
                              }
                            />
                          </td>
                          <td className="p-1.5">
                            <Input
                              className="h-8 text-xs font-mono"
                              placeholder="Opsional"
                              value={row.nisn}
                              onChange={(e) =>
                                updateDraft(row.uid, { nisn: e.target.value })
                              }
                            />
                          </td>
                          <td className="p-1.5">
                            <Input
                              className="h-8 text-xs"
                              type="email"
                              value={row.email}
                              onChange={(e) =>
                                updateDraft(row.uid, { email: e.target.value })
                              }
                            />
                          </td>
                          <td className="p-1.5 align-middle">
                            {row.selected && blocking.length > 0 ? (
                              <span className="text-destructive">
                                {blocking.join(", ")}
                              </span>
                            ) : warnings.length > 0 ? (
                              <span className="text-amber-600">
                                {warnings.join(", ")}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">OK</span>
                            )}
                          </td>
                          <td className="p-1.5">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-destructive"
                              onClick={() =>
                                setDrafts((prev) =>
                                  prev.filter((d) => d.uid !== row.uid)
                                )
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Tutup
            </Button>
            <Button
              type="button"
              disabled={isPending || validSelected.length === 0 || !activeClassroom}
              onClick={() => setConfirmSaveOpen(true)}
            >
              Simpan {validSelected.length} Siswa ke{" "}
              {activeClassroom?.name ?? "Kelas"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmSaveOpen}
        onOpenChange={setConfirmSaveOpen}
        title="Apakah kamu yakin ingin menyimpan data siswa ini?"
        description={`Sebanyak ${validSelected.length} siswa baru akan dibuatkan akun dan dimasukkan ke kelas ${activeClassroom?.name ?? ""} (${activeClassroom?.majorCode ?? ""}), angkatan ${cohortText}.`}
        confirmLabel="Ya, Simpan Semua Siswa"
        destructive={false}
        loading={isPending}
        onConfirm={handleConfirmImport}
      />
    </>
  );
}