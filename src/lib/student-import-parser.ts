/**
 * Parser data siswa untuk fitur "Scan Foto / Impor Otomatis".
 * Murni fungsi (tanpa React / DOM) supaya mudah dites.
 *
 * Aturan klasifikasi angka:
 *  - 10 digit  -> NISN
 *  - 4-9 digit -> NIS
 *  - 16 digit  -> dianggap NIK, DIABAIKAN (data sensitif, tidak diimpor)
 */

export interface ParsedStudent {
  name: string;
  nis: string;
  nisn: string;
  email: string;
  majorCode?: string;
  gradeCode?: string;
  classroomName?: string;
}

export const INTERNAL_EMAIL_DOMAIN = "nis.ams.local";

export function makeInternalNisEmail(
  nis: string,
  usedEmails: Set<string>,
  seq: number
): string {
  const clean = nis.replace(/[^a-zA-Z0-9]/g, "").toLowerCase() || `siswa${seq}`;
  let candidate = `${clean}@${INTERNAL_EMAIL_DOMAIN}`;
  let counter = 2;
  while (usedEmails.has(candidate)) {
    candidate = `${clean}.${counter}@${INTERNAL_EMAIL_DOMAIN}`;
    counter++;
  }
  usedEmails.add(candidate);
  return candidate;
}

export function compareNames(a: string, b: string): number {
  return a.localeCompare(b, "id", { sensitivity: "base" });
}

const HEADER_WORDS = new Set([
  "no",
  "nama",
  "siswa",
  "nisn",
  "nis",
  "absen",
  "email",
  "kelas",
  "jurusan",
  "name",
  "student",
]);

const TITLE_RE =
  /\b(daftar|absensi|tahun\s*ajaran|wali\s*kelas|semester|mata\s*pelajaran)\b/i;

/** Baris judul/header tabel, bukan data siswa. */
export function isHeaderOrTitleLine(line: string): boolean {
  if (/\d{4,}/.test(line)) return false; // baris yang punya NIS/NISN pasti data
  if (TITLE_RE.test(line)) return true;
  const words = line.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  const hits = words.filter((w) => HEADER_WORDS.has(w)).length;
  return hits >= 2;
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
// token angka (boleh salah baca OCR: O/o -> 0, I/l -> 1)
const NUMERIC_TOKEN_RE = /\b[0-9OoIl]{4,16}\b/g;

function fixOcrDigits(token: string): string | null {
  const digits = token.replace(/[^0-9]/g, "").length;
  if (digits < 3) return null; // kata biasa seperti "OLIO", bukan angka
  return token.replace(/[Oo]/g, "0").replace(/[Il]/g, "1");
}

export interface ParseLineOptions {
  /** true bila teks berasal dari OCR (aktifkan pembersihan noise) */
  fromOcr?: boolean;
}

interface RawParsedLine {
  name: string;
  nis: string;
  nisn: string;
  email: string;
}

export function parseStudentLine(
  rawLine: string,
  options: ParseLineOptions = {}
): RawParsedLine | null {
  const line = rawLine.replace(/\u00a0/g, " ").trim();
  if (line.length < 2) return null;
  if (isHeaderOrTitleLine(line)) return null;

  let working = line;

  // email (jika ada)
  const emailMatch = working.match(EMAIL_RE);
  const email = emailMatch ? emailMatch[0].toLowerCase() : "";
  if (emailMatch) working = working.replace(emailMatch[0], " ");

  // nomor absen di depan: "1.", "02)", "3 -", atau "12 " sebelum huruf
  working = working.replace(/^\s*\d{1,3}\s*[.):\-–]\s*/, "");
  working = working.replace(/^\s*\d{1,3}\s+(?=\p{L})/u, "");

  // angka: NISN (10 digit) / NIS (4-9 digit) / NIK (16 digit, diabaikan)
  let nis = "";
  let nisn = "";
  working = working.replace(NUMERIC_TOKEN_RE, (token) => {
    const fixed = fixOcrDigits(token);
    if (!fixed) return token;
    if (fixed.length === 10) {
      if (!nisn) nisn = fixed;
    } else if (fixed.length >= 4 && fixed.length <= 9) {
      if (!nis) nis = fixed;
    }
    // panjang lain (mis. 16 digit = NIK) dibuang dari nama dan tidak dipakai
    return " ";
  });

  // bersihkan nama
  const tokens = working
    .replace(/[’`´]/g, "'")
    .replace(/[^\p{L}\s.'-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter((t) => /\p{L}/u.test(t));

  if (options.fromOcr) {
    // noise OCR di tepi: huruf tunggal huruf kecil (sisa garis tabel, mis. "f")
    // atau huruf besar yang mirip angka/garis (I, O, S)
    const isNoise = (t: string) => /^[\p{Ll}]$/u.test(t) || /^[IOS]$/.test(t);
    while (tokens.length > 1 && isNoise(tokens[0]!)) tokens.shift();
    while (tokens.length > 1 && isNoise(tokens[tokens.length - 1]!)) tokens.pop();
  }

  const name = tokens.join(" ").trim();
  if (name.length < 2 || !/\p{L}{2,}/u.test(name)) return null;

  return { name, nis, nisn, email };
}

export interface ParseTextResult {
  students: ParsedStudent[];
  /** baris yang dibuang karena dianggap noise (judul / header / sampah OCR) */
  ignoredLines: string[];
}

/**
 * Parse teks bebas (hasil OCR / tempel dari WhatsApp, Word, Excel).
 * Pada mode OCR: jika sebagian besar baris memiliki NIS/NISN, baris yang tidak
 * punya angka sama sekali dianggap sampah (judul, header, noise) dan dibuang.
 */
export function parseStudentTextDetailed(
  rawText: string,
  options: ParseLineOptions = {}
): ParseTextResult {
  const parsed: { line: string; row: RawParsedLine }[] = [];
  for (const line of rawText.split(/\r?\n/)) {
    const row = parseStudentLine(line, options);
    if (row) parsed.push({ line: line.trim(), row });
  }

  let kept = parsed;
  const ignoredLines: string[] = [];
  if (options.fromOcr && parsed.length >= 5) {
    const withNumbers = parsed.filter((p) => p.row.nis || p.row.nisn).length;
    if (withNumbers / parsed.length >= 0.6) {
      kept = [];
      for (const p of parsed) {
        if (p.row.nis || p.row.nisn) kept.push(p);
        else ignoredLines.push(p.line);
      }
    }
  }

  const usedEmails = new Set<string>();
  for (const { row } of kept) if (row.email) usedEmails.add(row.email);

  const students: ParsedStudent[] = kept.map(({ row }, i) => ({
    name: row.name,
    nis: row.nis,
    nisn: row.nisn,
    email: row.email || makeInternalNisEmail(row.nis, usedEmails, i + 1),
  }));
  return { students, ignoredLines };
}

export function parseStudentText(
  rawText: string,
  options: ParseLineOptions = {}
): ParsedStudent[] {
  return parseStudentTextDetailed(rawText, options).students;
}

// ---------- Excel / CSV ----------

const normKey = (v: unknown) =>
  String(v ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

const COLS = {
  name: ["name", "nama", "namasiswa", "namalengkap", "namapesertadidik"],
  nis: ["nis", "noinduk", "nomorinduk"],
  nisn: ["nisn"],
  email: ["email", "emailsiswa"],
  classroom: ["kelas", "classroomname", "rombel", "namakelas"],
  major: ["jurusan", "majorcode", "kodejurusan"],
  grade: ["tingkat", "gradecode", "tingkatkelas"],
} as const;

type ColField = keyof typeof COLS;

function cellText(v: unknown): string {
  return String(v ?? "").replace(/\u00a0/g, " ").trim();
}

/** NISN selalu 10 digit; Excel sering membuang nol di depan. */
export function normalizeNisn(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length >= 8 && digits.length < 10) return digits.padStart(10, "0");
  return digits;
}

/**
 * Parse baris-baris sheet (array of array, mis. dari
 * XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false })).
 * Header dicari otomatis (boleh "NAMA SISWA", "Nama", "name", dst.).
 * Jika tidak ada header, tiap baris diparse seperti teks biasa.
 */
export function parseStudentSheetRows(rows: unknown[][]): ParsedStudent[] {
  let headerIdx = -1;
  const colIndex: Partial<Record<ColField, number>> = {};

  for (let r = 0; r < Math.min(rows.length, 20); r++) {
    const row = rows[r] ?? [];
    const found: Partial<Record<ColField, number>> = {};
    row.forEach((cell, c) => {
      const key = normKey(cell);
      if (!key) return;
      (Object.keys(COLS) as ColField[]).forEach((field) => {
        if (found[field] === undefined && COLS[field].some((k) => k === key)) {
          found[field] = c;
        }
      });
    });
    if (found.name !== undefined) {
      headerIdx = r;
      Object.assign(colIndex, found);
      break;
    }
  }

  // tanpa header: perlakukan sebagai teks
  if (headerIdx === -1) {
    const text = rows
      .map((row) => (row ?? []).map(cellText).filter(Boolean).join("  "))
      .join("\n");
    return parseStudentText(text);
  }

  const usedEmails = new Set<string>();
  const result: ParsedStudent[] = [];
  let seq = 0;

  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r] ?? [];
    const get = (f: ColField) =>
      colIndex[f] === undefined ? "" : cellText(row[colIndex[f]!]);

    const name = get("name").replace(/\s+/g, " ");
    if (!name) continue;
    seq++;

    const nis = get("nis").replace(/\s+/g, "");
    const nisn = normalizeNisn(get("nisn"));
    let email = get("email").toLowerCase();
    if (email) usedEmails.add(email);
    else email = makeInternalNisEmail(nis, usedEmails, seq);

    result.push({
      name,
      nis,
      nisn,
      email,
      classroomName: get("classroom") || undefined,
      majorCode: get("major") || undefined,
      gradeCode: get("grade") || undefined,
    });
  }
  return result;
}

// ---------- Validasi draft di tabel pratinjau ----------

export interface DraftIssueInput {
  uid: string;
  selected: boolean;
  name: string;
  nis: string;
  nisn: string;
  email: string;
}

export interface DraftIssues {
  /** menghalangi penyimpanan */
  blocking: string[];
  /** hanya peringatan */
  warnings: string[];
}

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function findDraftIssues(
  rows: DraftIssueInput[]
): Map<string, DraftIssues> {
  const count = (pick: (r: DraftIssueInput) => string) => {
    const m = new Map<string, number>();
    for (const r of rows) {
      if (!r.selected) continue;
      const k = pick(r).trim().toLowerCase();
      if (k) m.set(k, (m.get(k) ?? 0) + 1);
    }
    return m;
  };
  const nisCount = count((r) => r.nis);
  const nisnCount = count((r) => r.nisn);
  const emailCount = count((r) => r.email);

  const out = new Map<string, DraftIssues>();
  for (const r of rows) {
    const blocking: string[] = [];
    const warnings: string[] = [];
    if (!r.name.trim()) blocking.push("Nama kosong");
    if (!r.nis.trim()) blocking.push("NIS kosong");
    else if (r.selected && (nisCount.get(r.nis.trim().toLowerCase()) ?? 0) > 1)
      blocking.push("NIS ganda");
    if (r.selected && r.nisn.trim()) {
      if ((nisnCount.get(r.nisn.trim().toLowerCase()) ?? 0) > 1)
        blocking.push("NISN ganda");
      else if (!/^\d{10}$/.test(r.nisn.trim()))
        warnings.push("NISN bukan 10 digit");
    }
    if (!SIMPLE_EMAIL_RE.test(r.email.trim())) blocking.push("Email tidak valid");
    else if (r.selected && (emailCount.get(r.email.trim().toLowerCase()) ?? 0) > 1)
      blocking.push("Email ganda");
    out.set(r.uid, { blocking, warnings });
  }
  return out;
}