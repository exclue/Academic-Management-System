import { ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Lencana Wali Kelas yang selalu jelas terbaca (warna solid, teks tebal).
 * Dipakai di semua halaman supaya status wali kelas konsisten.
 */
export function HomeroomBadge({
  classroomName,
  size = "md",
  className,
}: {
  /** Jika diisi, tampil "Wali Kelas X RPL 1"; jika kosong hanya "Wali Kelas". */
  classroomName?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full bg-primary font-semibold text-primary-foreground shadow-sm whitespace-nowrap",
        size === "sm" && "px-2 py-0.5 text-[11px] [&>svg]:size-3",
        size === "md" && "px-2.5 py-1 text-xs [&>svg]:size-3.5",
        size === "lg" && "px-3.5 py-1.5 text-sm [&>svg]:size-4",
        className
      )}
    >
      <ShieldCheck aria-hidden />
      {classroomName ? `Wali Kelas ${classroomName}` : "Wali Kelas"}
    </span>
  );
}
