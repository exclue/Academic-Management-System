import Link from "next/link";
import { GraduationCap } from "lucide-react";
import { cn } from "@/lib/utils";

interface LogoProps {
  href?: string;
  subtitle?: string;
  className?: string;
}

export function Logo({ href = "/", subtitle, className }: LogoProps) {
  const inner = (
    <div className={cn("flex items-center gap-2.5", className)}>
      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
        <GraduationCap className="h-4.5 w-4.5" />
      </div>
      <div className="flex flex-col leading-tight">
        <span className="text-sm font-semibold tracking-tight text-foreground">
          Academic MS
        </span>
        {subtitle ? (
          <span className="text-[11px] font-medium text-muted-foreground">
            {subtitle}
          </span>
        ) : null}
      </div>
    </div>
  );

  if (!href) return inner;
  return (
    <Link href={href} className="inline-flex items-center focus:outline-none">
      {inner}
    </Link>
  );
}
