import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { AgeTag, GradingTag } from "@/lib/assignment-tags";

export function AgeTagBadge({ tag }: { tag: AgeTag }) {
  if (!tag) return null;
  return (
    <Badge
      variant="outline"
      className={cn(
        "border text-[11px]",
        tag === "NEW"
          ? "border-[#C9DED0] bg-[#E6EFE9] text-[#325941]"
          : "border-[#E2DFD7] bg-[#F3F1EA] text-[#66655F]"
      )}
    >
      {tag === "NEW" ? "Tugas Baru" : "Tugas Lama"}
    </Badge>
  );
}

export function GradingTagBadge({ tag }: { tag: GradingTag }) {
  const map = {
    NO_SUBMISSION: {
      label: "Belum ada pengumpulan",
      cls: "border-[#E2DFD7] bg-[#F3F1EA] text-[#66655F]",
    },
    NOT_ALL_GRADED: {
      label: "Belum semua dinilai",
      cls: "border-[#EAD6B8] bg-[#F7EFE2] text-[#855B24]",
    },
    ALL_GRADED: {
      label: "Sudah dinilai semua",
      cls: "border-[#C2DEC8] bg-[#E4EFE6] text-[#2B5937]",
    },
  } as const;
  const { label, cls } = map[tag];
  return (
    <Badge variant="outline" className={cn("border text-[11px]", cls)}>
      {label}
    </Badge>
  );
}
