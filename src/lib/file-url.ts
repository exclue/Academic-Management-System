/**
 * Mengubah URL file (Vercel Blob private maupun lokal `/api/files/...`)
 * menjadi endpoint proxy terautentikasi agar bebas 403 Forbidden dan bisa
 * langsung terunduh (`download: true`) tanpa membuka halaman baru.
 */
export function toProtectedFileUrl(
  url: string | null | undefined,
  options?: { download?: boolean; name?: string }
): string {
  if (!url) return "";
  const isManaged =
    url.startsWith("/api/files/") || url.includes(".blob.vercel-storage.com/");
  if (!isManaged) return url;

  const params = new URLSearchParams({ url });
  if (options?.download) params.set("download", "1");
  if (options?.name) params.set("name", options.name);
  return `/api/download?${params.toString()}`;
}
