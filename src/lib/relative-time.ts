/**
 * Label waktu relatif berbahasa Indonesia: "Baru saja", "5 jam lalu",
 * "1 hari lalu", "2 minggu lalu", "1 bulan lalu", "1 tahun lalu".
 * Dipakai bersama tanggal lengkap supaya pembaruan lama tetap jelas kapan terjadinya.
 */
export function relativeTimeId(date: Date | string, now: Date = new Date()): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const diffMs = Math.max(0, now.getTime() - d.getTime());
  const minutes = Math.floor(diffMs / 60_000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (minutes < 1) return "Baru saja";
  if (minutes < 60) return `${minutes} menit lalu`;
  if (hours < 24) return `${hours} jam lalu`;
  if (days < 7) return `${days} hari lalu`;
  if (days < 30) return `${Math.floor(days / 7)} minggu lalu`;
  if (days < 365) return `${Math.floor(days / 30)} bulan lalu`;
  return `${Math.floor(days / 365)} tahun lalu`;
}

/** Dianggap "baru" bila usianya kurang dari 24 jam. */
export function isRecent(date: Date | string, now: Date = new Date()): boolean {
  const d = typeof date === "string" ? new Date(date) : date;
  return now.getTime() - d.getTime() < 24 * 60 * 60 * 1000;
}
