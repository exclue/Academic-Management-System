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

function makeInternalNisEmail(
  nis: string,
  usedEmails: Set<string>,
  seq: number
): string {
  const clean = nis.replace(/[^a-zA-Z0-9]/g, "").toLowerCase() || `siswa${seq}`;
  let candidate = `${clean}@nis.ams.local`;
  let counter = 2;
  while (usedEmails.has(candidate)) {
    candidate = `${clean}.${counter}@nis.ams.local`;
    counter++;
  }
  usedEmails.add(candidate);
  return candidate;
}

const NOISE_HEADER_RE =
  /^(no\.?\s*$|no\.?\s*absen|nama\s*(lengkap|siswa)?$|nisn?$|email$|kelas$|jurusan$|daftar\s*(hadir|siswa|absen)|absensi|tahun\s*ajaran|wali\s*kelas)/i;

function parseTextLinesToDrafts(
  rawText: string,
  startingNisBase = 12677
): ScannedStudentDraft[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 2);

  const usedEmails = new Set<string>();
  const drafts: ScannedStudentDraft[] = [];
  let seq = 0;

  for (const line of lines) {
    if (NOISE_HEADER_RE.test(line)) continue;

    // Split if tabular (tab, semicolon, pipe, or multiple spaces)
    const emailMatch = line.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    const extractedEmail = emailMatch ? emailMatch[0].toLowerCase() : "";

    let working = line;
    if (extractedEmail) {
      working = working.replace(emailMatch![0], " ");
    }

    // Strip leading absent number like "1.", "02)", "3 -", "12 "
    working = working.replace(/^\d{1,3}\s*[.):\-–]\s*/, "");
    working = working.replace(/^\d{1,3}\s+(?=[A-Za-z])/, "");

    // Look for numeric tokens (>= 4 digits) as NISN (10 digits starting 00) or short NIS (e.g. 12677)
    const numberTokens = working.match(/\b\d{4,16}\b/g) ?? [];
    let nis = "";
    let nisn = "";
    for (const num of numberTokens) {
      if (num.length === 10 && num.startsWith("0") && !nisn) {
        nisn = num;
      } else if (!nis) {
        nis = num;
      } else if (!nisn) {
        nisn = num;
      }
      working = working.replace(num, " ");
    }

    // Clean separators and stray symbols around the name
    const cleanName = working
      .replace(/[|;\t,]+/g, " ")
      .replace(/\s{2,}/g, " ")
      .replace(/^[^A-Za-z]+|[^A-Za-z.']+$/g, "")
      .trim();

    if (cleanName.length < 2 || NOISE_HEADER_RE.test(cleanName)) continue;
    // Skip lines that have no letters at all
    if (!/[A-Za-z]{2,}/.test(cleanName)) continue;

    const resolvedNis = nis || String(startingNisBase + seq);
    const resolvedEmail =
      extractedEmail || makeInternalNisEmail(resolvedNis, usedEmails, seq + 1);
    if (extractedEmail) usedEmails.add(extractedEmail);

    drafts.push({
      uid: `${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 7)}`,
      selected: true,
      name: cleanName,
      nis: resolvedNis,
      nisn,
      email: resolvedEmail,
    });
    seq++;
  }

  return drafts.sort((a, b) =>
    a.name.localeCompare(b.name, "id", { sensitivity: "base" })
  );
}

export function StudentScanImportDialog({
  open,
  onOpenChange,
  classrooms,
  fixedClassroomId,
  defaultCohortYear = new Date().getFullYear(),
  onImported,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  classrooms: ClassroomIntegrationOption[];
  fixedClassroomId?: string;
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
  const [cohortYear, setCohortYear] = useState<number>(defaultCohortYear);

  const [scanning, setScanning] = useState(false);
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

  const selectedDrafts = useMemo(
    () => drafts.filter((d) => d.selected && d.name.trim() && d.email.trim() && d.nis.trim()),
    [drafts]
  );

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (previewImageUrl) {
      URL.revokeObjectURL(previewImageUrl);
    }
    const objUrl = URL.createObjectURL(file);
    setPreviewImageUrl(objUrl);
    setScanning(true);
    setScanProgress(5);

    try {
      const { createWorker } = await import("tesseract.js");
      let worker;
      try {
        worker = await createWorker("ind+eng", undefined, {
          logger: (m) => {
            if (m.status === "recognizing text" && typeof m.progress === "number") {
              setScanProgress(Math.max(10, Math.round(m.progress * 100)));
            }
          },
        });
      } catch {
        worker = await createWorker("eng", undefined, {
          logger: (m) => {
            if (m.status === "recognizing text" && typeof m.progress === "number") {
              setScanProgress(Math.max(10, Math.round(m.progress * 100)));
            }
          },
        });
      }

      const {
        data: { text },
      } = await worker.recognize(file);
      await worker.terminate();

      setRawText(text);
      const parsed = parseTextLinesToDrafts(text);
      setDrafts(parsed);

      if (parsed.length === 0) {
        toast.warning(
          "Teks terbaca namun belum ada baris siswa terdeteksi. Anda dapat mengedit teks mentah atau menambah baris manual."
        );
      } else {
        toast.success(
          `Berhasil memindai ${parsed.length} data siswa (diurutkan A–Z). Silakan periksa sebelum menyimpan.`
        );
      }
    } catch {
      toast.error(
        "Gagal memproses OCR gambar. Pastikan gambar cukup jelas atau gunakan mode Tempel Teks / Excel."
      );
    } finally {
      setScanning(false);
      setScanProgress(0);
    }
  }

  async function handleExcelUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]!];
      if (!sheet) {
        toast.error("File Excel kosong");
        return;
      }
      const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
      const usedEmails = new Set<string>();

      const parsed: ScannedStudentDraft[] = raw
        .map((r, idx) => {
          const name = String(
            r.name ?? r.Nama ?? r["Nama Lengkap"] ?? r.NAMA ?? ""
          ).trim();
          const nisRaw = String(r.nis ?? r.NIS ?? "").trim();
          const nis = nisRaw || String(12677 + idx);
          const nisn = String(r.nisn ?? r.NISN ?? "").trim();
          const emailRaw = String(r.email ?? r.Email ?? "").trim().toLowerCase();
          const email =
            emailRaw || makeInternalNisEmail(nis, usedEmails, idx + 1);
          if (emailRaw) usedEmails.add(emailRaw);

          return {
            uid: `xlsx-${idx}-${Date.now()}`,
            selected: Boolean(name),
            name,
            nis,
            nisn,
            email,
            majorCode: r.majorCode ?? r.Jurusan ? String(r.majorCode ?? r.Jurusan) : undefined,
            gradeCode: r.gradeCode ?? r.Tingkat ? String(r.gradeCode ?? r.Tingkat) : undefined,
            classroomName:
              r.classroomName ?? r.Kelas ? String(r.classroomName ?? r.Kelas) : undefined,
          };
        })
        .filter((d) => d.name.length > 0)
        .sort((a, b) =>
          a.name.localeCompare(b.name, "id", { sensitivity: "base" })
        );

      setDrafts(parsed);
      toast.success(
        `${parsed.length} data siswa dibaca dari file dan diurutkan A–Z.`
      );
    } catch {
      toast.error("Gagal membaca file Excel / CSV");
    }
  }

  function handleParseRawText() {
    const parsed = parseTextLinesToDrafts(rawText);
    setDrafts(parsed);
    if (parsed.length === 0) {
      toast.error("Tidak ada baris nama siswa yang terdeteksi dari teks.");
    } else {
      toast.success(`${parsed.length} baris siswa terbaca & diurutkan A–Z.`);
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
    const seq = drafts.length;
    const nis = String(12677 + seq);
    setDrafts((prev) => [
      ...prev,
      {
        uid: `manual-${Date.now()}-${seq}`,
        selected: true,
        name: "",
        nis,
        nisn: "",
        email: `${nis}@nis.ams.local`,
      },
    ]);
  }

  function updateDraft(
    uid: string,
    patch: Partial<ScannedStudentDraft>
  ) {
    setDrafts((prev) =>
      prev.map((d) => (d.uid === uid ? { ...d, ...patch } : d))
    );
  }

  function sortDraftsAZ() {
    setDrafts((prev) =>
      [...prev].sort((a, b) =>
        a.name.localeCompare(b.name, "id", { sensitivity: "base" })
      )
    );
  }

  function handleConfirmImport() {
    if (!activeClassroom) {
      toast.error("Pilih kelas tujuan terlebih dahulu.");
      return;
    }
    if (selectedDrafts.length === 0) {
      toast.error("Minimal satu baris siswa valid harus dicentang.");
      return;
    }

    startTransition(async () => {
      const res = await bulkImportStudentsAction(
        selectedDrafts.map((d) => ({
          name: d.name.trim(),
          email: d.email.trim(),
          nis: d.nis.trim(),
          nisn: d.nisn.trim() || undefined,
          classroomName: d.classroomName ?? activeClassroom.name,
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
        setDrafts([]);
        setRawText("");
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
              <Label>Angkatan</Label>
              <Input
                type="number"
                value={cohortYear}
                onChange={(e) => setCohortYear(Number(e.target.value))}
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
                      Mendukung JPG, PNG, WebP. Contoh isi foto: `1. Ahmad Fauzi`
                      atau `12677 - Ahmad Fauzi`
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
                    Membaca teks dari foto (OCR)... {scanProgress}%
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
                    Cukup isi kolom `name` dan `nis` (contoh: 12677). Siswa login
                    menggunakan NIS, sedangkan `email` dan `nisn` bersifat
                    opsional.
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
                  Tempel Daftar Siswa (satu siswa per baris, misal dari WhatsApp /
                  Word / Excel)
                </Label>
                <Textarea
                  rows={5}
                  placeholder={`Contoh:\n1. Ahmad Fauzi\n2. Budi Santoso - 12677\n3. Citra Lestari - 12678`}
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
                Pratinjau Data Siswa Terbaca ({selectedDrafts.length} siap
                disimpan · Urut Absen A–Z)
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
                      <th className="p-2 w-8"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {drafts.map((row, idx) => (
                      <tr key={row.uid}>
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
                              updateDraft(row.uid, { nis: e.target.value })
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
                    ))}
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
              disabled={isPending || selectedDrafts.length === 0 || !activeClassroom}
              onClick={() => setConfirmSaveOpen(true)}
            >
              Simpan {selectedDrafts.length} Siswa ke{" "}
              {activeClassroom?.name ?? "Kelas"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmSaveOpen}
        onOpenChange={setConfirmSaveOpen}
        title="Apakah kamu yakin ingin menyimpan data siswa ini?"
        description={`Sebanyak ${selectedDrafts.length} siswa baru akan dibuatkan akun dan dimasukkan ke kelas ${activeClassroom?.name ?? ""} (${activeClassroom?.majorCode ?? ""}).`}
        confirmLabel="Ya, Simpan Semua Siswa"
        destructive={false}
        loading={isPending}
        onConfirm={handleConfirmImport}
      />
    </>
  );
}
