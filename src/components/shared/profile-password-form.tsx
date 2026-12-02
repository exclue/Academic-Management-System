"use client";

import { useState } from "react";
import { Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { changePassword } from "@/lib/auth-client";
import { changePasswordSchema } from "@/schemas";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ProfilePasswordForm({
  roleLabel,
}: {
  roleLabel: "Siswa" | "Guru";
}) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const resetHint = roleLabel === "Guru" ? "Teacher123!" : "Student123!";

  function handlePreSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = changePasswordSchema.safeParse({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Periksa input password");
      return;
    }
    setConfirmOpen(true);
  }

  async function executeChangePassword() {
    setSubmitting(true);
    try {
      const { error } = await changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: false,
      });
      setConfirmOpen(false);
      if (error) {
        toast.error(error.message || "Password saat ini tidak sesuai");
        return;
      }
      await fetch("/api/auth/clear-must-change", { method: "POST" }).catch(
        () => {}
      );
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password berhasil diganti!");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-primary" />
            <CardTitle className="text-base">Ganti Password</CardTitle>
          </div>
          <CardDescription>
            Ubah password akun Anda secara mandiri. Jika suatu saat lupa
            password, hubungi Super Admin untuk mereset ke password standar (
            <span className="font-mono font-medium">{resetHint}</span>).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handlePreSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="profile-current-pass">Password Saat Ini</Label>
              <Input
                id="profile-current-pass"
                type={showPasswords ? "text" : "password"}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="profile-new-pass">
                  Password Baru (min. 8 karakter)
                </Label>
                <Input
                  id="profile-new-pass"
                  type={showPasswords ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="profile-confirm-pass">
                  Konfirmasi Password Baru
                </Label>
                <Input
                  id="profile-confirm-pass"
                  type={showPasswords ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowPasswords((v) => !v)}
              >
                {showPasswords ? (
                  <>
                    <EyeOff className="mr-1.5 h-3.5 w-3.5" />
                    Sembunyikan Password
                  </>
                ) : (
                  <>
                    <Eye className="mr-1.5 h-3.5 w-3.5" />
                    Tampilkan Password
                  </>
                )}
              </Button>

              <Button type="submit" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  "Simpan Password Baru"
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Apakah kamu yakin ingin mengganti password akun ini?"
        description="Pastikan Anda mengingat password baru Anda untuk login berikutnya."
        confirmLabel="Ya, Ganti Password"
        destructive={false}
        loading={submitting}
        onConfirm={executeChangePassword}
      />
    </>
  );
}
