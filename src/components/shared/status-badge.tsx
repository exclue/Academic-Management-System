import { CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<string, { label: string; className: string }> = {
  // Submission statuses
  NOT_STARTED: {
    label: "Not Started",
    className: "bg-[#F3F1EA] text-[#66655F] border-[#E2DFD7]",
  },
  IN_PROGRESS: {
    label: "In Progress",
    className: "bg-[#EAEFF4] text-[#35536B] border-[#CFDCE6]",
  },
  SUBMITTED: {
    label: "Submitted",
    className: "bg-[#E6EFE9] text-[#325941] border-[#C9DED0]",
  },
  LATE_SUBMITTED: {
    label: "Late Submitted",
    className: "bg-[#F7EFE2] text-[#855B24] border-[#EAD6B8]",
  },
  GRADED: {
    label: "Graded",
    className: "bg-[#E4EFE6] text-[#2B5937] border-[#C2DEC8]",
  },
  MISSING: {
    label: "Missing",
    className: "bg-[#F7E7E6] text-[#8C342E] border-[#E8C5C2]",
  },
  REVISION_REQUESTED: {
    label: "Revision Needed",
    className: "bg-[#F7ECE4] text-[#8A4A23] border-[#E8CEBC]",
  },

  // Account & verification statuses
  ACTIVE: {
    label: "Active",
    className: "bg-[#E4EFE6] text-[#2B5937] border-[#C2DEC8]",
  },
  PENDING: {
    label: "Pending",
    className: "bg-[#F7EFE2] text-[#855B24] border-[#EAD6B8]",
  },
  VERIFIED: {
    label: "Verified",
    className: "bg-[#E4EFE6] text-[#2B5937] border-[#C2DEC8]",
  },
  APPROVED: {
    label: "Approved",
    className: "bg-[#E4EFE6] text-[#2B5937] border-[#C2DEC8]",
  },
  REJECTED: {
    label: "Rejected",
    className: "bg-[#F7E7E6] text-[#8C342E] border-[#E8C5C2]",
  },
  INACTIVE: {
    label: "Inactive",
    className: "bg-[#EFECE6] text-[#6E6D67] border-[#DEDAD2]",
  },
  ALUMNI: {
    label: "Alumni",
    className: "bg-[#EAEFF4] text-[#35536B] border-[#CFDCE6]",
  },

  // Assignment & room statuses
  DRAFT: {
    label: "Draft",
    className: "bg-[#F3F1EA] text-[#66655F] border-[#E2DFD7]",
  },
  PUBLISHED: {
    label: "Published",
    className: "bg-[#E4EFE6] text-[#2B5937] border-[#C2DEC8]",
  },
  ARCHIVED: {
    label: "Archived",
    className: "bg-[#EFECE6] text-[#6E6D67] border-[#DEDAD2]",
  },
  AVAILABLE: {
    label: "Available",
    className: "bg-[#E4EFE6] text-[#2B5937] border-[#C2DEC8]",
  },
  OCCUPIED: {
    label: "Occupied",
    className: "bg-[#EAEFF4] text-[#35536B] border-[#CFDCE6]",
  },
  MAINTENANCE: {
    label: "Maintenance",
    className: "bg-[#F7EFE2] text-[#855B24] border-[#EAD6B8]",
  },
  UNAVAILABLE: {
    label: "Unavailable",
    className: "bg-[#F7E7E6] text-[#8C342E] border-[#E8C5C2]",
  },

  // Announcements
  NORMAL: {
    label: "Normal",
    className: "bg-[#F3F1EA] text-[#5C5B56] border-[#E2DFD7]",
  },
  IMPORTANT: {
    label: "Important",
    className: "bg-[#F7EFE2] text-[#855B24] border-[#EAD6B8]",
  },
  URGENT: {
    label: "Urgent",
    className: "bg-[#F7E7E6] text-[#8C342E] border-[#E8C5C2]",
  },

  // School Reports
  OPEN: {
    label: "Menunggu",
    className: "bg-[#F7EFE2] text-[#855B24] border-[#EAD6B8]",
  },
  IN_REVIEW: {
    label: "Diproses",
    className: "bg-[#EAEFF4] text-[#35536B] border-[#CFDCE6]",
  },
  RESOLVED: {
    label: "Selesai",
    className: "bg-[#E4EFE6] text-[#2B5937] border-[#C2DEC8]",
  },
};

export function StatusBadge({
  value,
  className,
}: {
  value: string;
  className?: string;
}) {
  const entry = STATUS_STYLES[value] ?? {
    label: value.replace(/_/g, " "),
    className: "bg-secondary text-secondary-foreground border-border",
  };
  const showGreenCheck = value === "VERIFIED" || value === "RESOLVED";

  return (
    <Badge
      variant="outline"
      className={cn(
        "font-medium tracking-normal gap-1",
        entry.className,
        className
      )}
    >
      {showGreenCheck ? (
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
      ) : null}
      {entry.label}
    </Badge>
  );
}
