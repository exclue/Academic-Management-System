"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { changePassword } from "@/lib/auth-client";
import { changePasswordSchema } from "@/schemas";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type ChangeValues = z.infer<typeof changePasswordSchema>;

export default function ForceChangePasswordPage() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<ChangeValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  async function onSubmit(values: ChangeValues) {
    setServerError(null);
    const { error } = await changePassword({
      currentPassword: values.currentPassword,
      newPassword: values.newPassword,
      revokeOtherSessions: false,
    });

    if (error) {
      const msg = error.message || "Gagal memperbarui password";
      setServerError(msg);
      toast.error(msg);
      return;
    }

    const res = await fetch("/api/auth/clear-must-change", { method: "POST" });
    const data = (await res.json()) as { role?: string };

    toast.success("Password berhasil diperbarui! Selamat datang.");
    if (data.role === "SUPER_ADMIN") router.push("/admin/dashboard");
    else if (data.role === "TEACHER") router.push("/teacher/dashboard");
    else router.push("/student/dashboard");
    router.refresh();
  }

  return (
    <Card className="border-border shadow-xs">
      <CardHeader className="space-y-1">
        <div className="flex items-center gap-2 text-amber-700 text-xs font-semibold">
          <ShieldAlert className="h-4 w-4" />
          Keamanan Login Pertama
        </div>
        <CardTitle className="text-xl font-semibold">
          Ganti Password Sementara
        </CardTitle>
        <CardDescription>
          Untuk melindungi akun Anda, ganti password sementara dari Super Admin
          dengan password pribadi minimal 8 karakter.
        </CardDescription>
      </CardHeader>
      <form onSubmit={form.handleSubmit(onSubmit)}>
        <CardContent className="space-y-4">
          {serverError ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {serverError}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="curr">Password Sementara Saat Ini</Label>
            <Input
              id="curr"
              type="password"
              {...form.register("currentPassword")}
            />
            {form.formState.errors.currentPassword ? (
              <p className="text-xs text-destructive">
                {form.formState.errors.currentPassword.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="newp">Password Baru</Label>
            <Input
              id="newp"
              type="password"
              {...form.register("newPassword")}
            />
            {form.formState.errors.newPassword ? (
              <p className="text-xs text-destructive">
                {form.formState.errors.newPassword.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="confp">Konfirmasi Password Baru</Label>
            <Input
              id="confp"
              type="password"
              {...form.register("confirmPassword")}
            />
            {form.formState.errors.confirmPassword ? (
              <p className="text-xs text-destructive">
                {form.formState.errors.confirmPassword.message}
              </p>
            ) : null}
          </div>
        </CardContent>
        <CardFooter className="pt-2">
          <Button
            type="submit"
            className="w-full"
            disabled={form.formState.isSubmitting}
          >
            {form.formState.isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Menyimpan...
              </>
            ) : (
              "Simpan Password Baru"
            )}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
