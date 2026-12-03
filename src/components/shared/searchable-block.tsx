"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";

/**
 * Pembungkus pencarian serbaguna. Cukup beri atribut `data-search="teks yang
 * bisa dicari"` pada setiap baris/kartu di dalamnya (<TableRow>, <div>, <Link>),
 * maka kotak pencarian di atas otomatis menyaring isinya. Bekerja untuk daftar
 * dari server component maupun client component.
 */
export function SearchableBlock({
  children,
  placeholder = "Cari data...",
  className,
}: {
  children: React.ReactNode;
  placeholder?: string;
  className?: string;
}) {
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState<{ visible: number; total: number } | null>(
    null
  );
  const ref = useRef<HTMLDivElement>(null);

  const apply = useCallback((q: string) => {
    const root = ref.current;
    if (!root) return;
    const needle = q.trim().toLowerCase();
    const nodes = root.querySelectorAll<HTMLElement>("[data-search]");
    let visible = 0;
    nodes.forEach((el) => {
      const match =
        !needle || (el.dataset.search ?? "").toLowerCase().includes(needle);
      if (el.hidden === match) el.hidden = !match;
      if (match) visible++;
    });
    setShown((prev) =>
      prev && prev.visible === visible && prev.total === nodes.length
        ? prev
        : { visible, total: nodes.length }
    );
  }, []);

  useEffect(() => {
    apply(query);
    const root = ref.current;
    if (!root) return;
    // Terapkan ulang filter bila daftar berubah (data baru, paginasi, dsb.)
    const observer = new MutationObserver(() => apply(query));
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [query, apply]);

  return (
    <div className={className}>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={placeholder}
            className="bg-card pl-9 pr-8"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label="Hapus pencarian"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
        {shown && query ? (
          <p className="text-xs text-muted-foreground">
            Menampilkan {shown.visible} dari {shown.total}
          </p>
        ) : null}
      </div>
      <div ref={ref}>{children}</div>
      {shown && query && shown.visible === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          Tidak ada hasil untuk “{query}”.
        </p>
      ) : null}
    </div>
  );
}
