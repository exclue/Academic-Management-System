"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { updateProfilePhotoAction } from "@/services/profile-actions";
import { toProtectedFileUrl } from "@/lib/file-url";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function ProfilePhotoUploader({
  name,
  currentImage,
}: {
  name: string;
  currentImage: string | null;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [uploading, setUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(currentImage);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Format foto harus JPG, JPEG, PNG, atau WEBP.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Ukuran foto profil maksimal 5 MB.");
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = (await res.json()) as { url?: string; error?: string };

      if (!res.ok || !data.url) {
        toast.error(data.error ?? "Gagal mengunggah foto profil");
        return;
      }

      startTransition(async () => {
        const saved = await updateProfilePhotoAction(data.url!);
        if (!saved.success) {
          toast.error(saved.error ?? "Gagal menyimpan foto profil");
          return;
        }
        setPreviewUrl(data.url!);
        toast.success("Foto profil diperbarui");
        router.refresh();
      });
    } finally {
      setUploading(false);
    }
  }

  function handleRemove() {
    startTransition(async () => {
      const res = await updateProfilePhotoAction(null);
      if (!res.success) {
        toast.error(res.error ?? "Gagal menghapus foto");
        return;
      }
      setPreviewUrl(null);
      toast.success("Foto profil dihapus");
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Foto Profil</CardTitle>
        <CardDescription>
          Unggah foto profil pribadi Anda (JPG, PNG, WEBP — maks 5 MB).
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <Avatar className="h-20 w-20 border border-border">
          {previewUrl ? (
            <AvatarImage src={toProtectedFileUrl(previewUrl)} alt={name} />
          ) : null}
          <AvatarFallback className="bg-primary/15 text-primary text-lg font-semibold">
            {getInitials(name)}
          </AvatarFallback>
        </Avatar>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground hover:bg-primary/90 transition-colors">
            {uploading || isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Camera className="h-3.5 w-3.5" />
            )}
            <span>
              {uploading
                ? "Mengunggah..."
                : previewUrl
                  ? "Ganti Foto"
                  : "Unggah Foto"}
            </span>
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={handleFileChange}
              disabled={uploading || isPending}
            />
          </label>

          {previewUrl ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={uploading || isPending}
              onClick={() => setConfirmRemoveOpen(true)}
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5 text-destructive" />
              Hapus Foto
            </Button>
          ) : null}
        </div>
      </CardContent>

      <ConfirmDialog
        open={confirmRemoveOpen}
        onOpenChange={setConfirmRemoveOpen}
        title="Apakah kamu yakin ingin menghapus foto profil?"
        description="Foto profil Anda akan dihapus dan digantikan kembali oleh inisial nama."
        confirmLabel="Ya, Hapus Foto"
        loading={isPending}
        onConfirm={() => {
          setConfirmRemoveOpen(false);
          handleRemove();
        }}
      />
    </Card>
  );
}
