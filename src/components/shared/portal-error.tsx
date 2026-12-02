"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PortalErrorState({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[StudyFlow Portal Error]", error);
  }, [error]);

  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-card px-6 py-14 text-center">
      <AlertTriangle className="h-9 w-9 text-destructive" />
      <h2 className="mt-3 text-lg font-semibold">Something went wrong</h2>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">
        We couldn&apos;t load this page. Please check your connection or try
        again.
      </p>
      <Button onClick={reset} className="mt-4" size="sm">
        Try again
      </Button>
    </div>
  );
}
