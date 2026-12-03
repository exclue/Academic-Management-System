const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Menentukan tahun awal ajaran berjalan sesuai kalender pendidikan Indonesia (Juli–Juni).
 * Bulan Juli–Desember (index >= 6) berada di TA `year/(year+1)`.
 * Bulan Januari–Juni (index < 6) berada di TA `(year-1)/year`.
 */
export function getCurrentSchoolStartYear(now: Date = new Date()): number {
  const year = now.getFullYear();
  const month = now.getMonth();
  return month >= 6 ? year : year - 1;
}

/**
 * Mengembalikan nama tahun ajaran & semester aktual berdasarkan tanggal server.
 */
export function getRealTimeAcademicPeriod(now: Date = new Date()): {
  schoolStartYear: number;
  academicYearName: string;
  semesterNumber: 1 | 2;
  semesterLabel: "Ganjil" | "Genap";
  maxAllowedEndYear: number;
} {
  const schoolStartYear = getCurrentSchoolStartYear(now);
  const semesterNumber: 1 | 2 = now.getMonth() >= 6 ? 1 : 2;
  return {
    schoolStartYear,
    academicYearName: `${schoolStartYear}/${schoolStartYear + 1}`,
    semesterNumber,
    semesterLabel: semesterNumber === 1 ? "Ganjil" : "Genap",
    maxAllowedEndYear: schoolStartYear + 1,
  };
}

/**
 * Memvalidasi apakah rentang tanggal & nama tahun ajaran sesuai dengan waktu nyata.
 */
export function validateAcademicYearTimeWindow(
  params: {
    name?: string;
    startDate: Date;
    endDate: Date;
  },
  now: Date = new Date()
): { valid: true } | { valid: false; error: string } {
  const { name, startDate, endDate } = params;

  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return { valid: false, error: "Format tanggal tahun ajaran tidak valid." };
  }
  if (endDate <= startDate) {
    return {
      valid: false,
      error: "Tanggal berakhir harus lebih besar dari tanggal mulai.",
    };
  }

  const durationDays = (endDate.getTime() - startDate.getTime()) / DAY_MS;
  if (durationDays < 180 || durationDays > 400) {
    return {
      valid: false,
      error:
        "Durasi tahun ajaran harus realistis (antara 180 hingga 400 hari / 2 semester penuh).",
    };
  }

  const startYear = startDate.getFullYear();
  const endYear = endDate.getFullYear();

  if (name) {
    const match = name.trim().match(/^(\d{4})\s*\/\s*(\d{4})$/);
    if (match) {
      const y1 = Number(match[1]);
      const y2 = Number(match[2]);
      if (y2 !== y1 + 1) {
        return {
          valid: false,
          error: `Format nama tahun ajaran "${name}" harus berurutan (contoh: 2026/2027).`,
        };
      }
      if (startYear !== y1 || endYear !== y2) {
        return {
          valid: false,
          error: `Tanggal mulai (${startYear}) dan berakhir (${endYear}) harus sesuai dengan nama tahun ajaran ${y1}/${y2}.`,
        };
      }
    }
  }

  const period = getRealTimeAcademicPeriod(now);
  const maxStartAllowed = new Date(now.getTime() + 30 * DAY_MS);

  if (startDate > maxStartAllowed) {
    return {
      valid: false,
      error: `Tahun ajaran belum dapat dibuka terlalu jauh ke masa depan. Saat ini (${now.toLocaleDateString("id-ID")}) masih dalam periode ${period.academicYearName} Semester ${period.semesterLabel}; tahun ajaran baru maksimal dibuka 30 hari sebelum tanggal mulai.`,
    };
  }

  // Izinkan periode berikutnya hanya jika memang sudah <= 30 hari menjelang Juli tahun depan
  const daysToNextJuly =
    (new Date(period.schoolStartYear + 1, 6, 1).getTime() - now.getTime()) /
    DAY_MS;
  const maxEndYear =
    daysToNextJuly <= 30
      ? period.maxAllowedEndYear + 1
      : period.maxAllowedEndYear;

  if (endYear > maxEndYear) {
    return {
      valid: false,
      error: `Tidak dapat mengatur atau memulai tahun ajaran hingga tahun ${endYear}. Saat ini masih berada di TA ${period.academicYearName} Semester ${period.semesterLabel}.`,
    };
  }

  return { valid: true };
}

/**
 * Memvalidasi apakah sebuah semester sudah boleh diaktifkan berdasarkan tanggal real-time.
 */
export function validateSemesterActivationTime(
  semester: { startDate: Date; label: string; academicYearName: string; endYear: number },
  now: Date = new Date()
): { valid: true } | { valid: false; error: string } {
  const period = getRealTimeAcademicPeriod(now);
  const maxActivationDate = new Date(now.getTime() + 14 * DAY_MS);

  if (semester.startDate > maxActivationDate) {
    return {
      valid: false,
      error: `Semester ${semester.label} (${semester.academicYearName}) baru dimulai pada ${semester.startDate.toLocaleDateString("id-ID")} dan belum dapat diaktifkan sekarang (maksimal H-14 sebelum mulai).`,
    };
  }

  const daysToNextJuly =
    (new Date(period.schoolStartYear + 1, 6, 1).getTime() - now.getTime()) /
    DAY_MS;
  const maxEndYear =
    daysToNextJuly <= 30
      ? period.maxAllowedEndYear + 1
      : period.maxAllowedEndYear;

  if (semester.endYear > maxEndYear) {
    return {
      valid: false,
      error: `TA ${semester.academicYearName} melampaui tahun ajaran berjalan (${period.academicYearName}) dan tidak dapat diaktifkan.`,
    };
  }

  return { valid: true };
}
