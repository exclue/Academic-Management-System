"use client";

import { useState, type ReactNode } from "react";
import { X } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * Bar aksi massal: muncul saat ada baris yang dicentang.
 * Dipakai di halaman siswa, kelas, guru, dan mata pelajaran.
 */
export function BulkActionBar({
  count,
  total,
  onSelectAll,
  onClear,
  children,
}: {
  count: number;
  total: number;
  onSelectAll: () => void;
  onClear: () => void;
  children: ReactNode;
}) {
  if (count === 0) return null;
  return (
    <div className="sticky bottom-3 z-20 flex flex-col gap-2 rounded-xl border border-border bg-popover p-3 shadow-lg sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className="font-semibold">{count} dipilih</span>
        {count < total ? (
          <button
            type="button"
            onClick={onSelectAll}
            className="text-primary underline-offset-4 hover:underline"
          >
            Pilih semua {total}
          </button>
        ) : null}
        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
          Batal pilih
        </button>
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

/**
 * Konfirmasi hapus massal. Jika jumlah >= typeToConfirmFrom,
 * admin harus mengetik kata HAPUS dulu supaya tidak terhapus tak sengaja.
 */
export function BulkDeleteDialog({
  open,
  onOpenChange,
  title,
  description,
  count,
  confirmLabel,
  loading,
  typeToConfirmFrom = 5,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  count: number;
  confirmLabel: string;
  loading: boolean;
  typeToConfirmFrom?: number;
  onConfirm: () => void;
}) {
  const [typed, setTyped] = useState("");
  const needsTyping = count >= typeToConfirmFrom;

  const blocked = needsTyping && typed.trim().toUpperCase() !== "HAPUS";

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) setTyped("");
        onOpenChange(nextOpen);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {needsTyping ? (
          <div className="space-y-1.5">
            <p className="text-sm text-muted-foreground">
              Ketik <span className="font-semibold text-foreground">HAPUS</span>{" "}
              untuk melanjutkan.
            </p>
            <Input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="HAPUS"
              autoComplete="off"
            />
          </div>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading}>Batal</AlertDialogCancel>
          <AlertDialogAction
            disabled={loading || blocked}
            className="bg-destructive text-white hover:bg-destructive/90"
            onClick={(e) => {
              e.preventDefault();
              onConfirm();
            }}
          >
            {loading ? "Menghapus..." : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
