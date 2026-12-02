"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Loader2, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { forgotPasswordSchema } from "@/schemas";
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

type ForgotValues = z.infer<typeof forgotPasswordSchema>;

export default function ForgotPasswordPage() {
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const form = useForm<ForgotValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  async function onSubmit(values: ForgotValues) {
    setErrorMsg(null);
    const res = await fetch("/api/auth/teacher-forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: values.email }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      message?: string;
      error?: string;
    };

    if (!res.ok) {
      const msg = data.error || "Gagal memproses permintaan reset";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    setSubmittedMsg(
      data.message ??
        "Akun guru teridentifikasi. Tautan reset password telah dikirim."
    );
    toast.success("Identifikasi guru berhasil!");
  }

  return (
    <Card className="border-border shadow-xs">
      <CardHeader className="space-y-1">
        <CardTitle className="text-xl font-semibold">
          Reset Password Guru
        </CardTitle>
        <CardDescription>
          Masukkan email guru yang terdaftar pada data guru sekolah untuk
          mengirim tautan reset password. (Siswa yang lupa password dapat
          menghubungi Super Admin untuk direset ke{" "}
          <span className="font-mono">Student123!</span>).
        </CardDescription>
      </CardHeader>

      {submittedMsg ? (
        <CardContent className="space-y-4">
          <div className="flex flex-col items-center rounded-xl border border-border bg-secondary/50 p-6 text-center">
            <MailCheck className="h-8 w-8 text-primary" />
            <h3 className="mt-3 text-base font-medium">
              Data Guru Teridentifikasi
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">{submittedMsg}</p>
          </div>
          <Button asChild variant="outline" className="w-full">
            <Link href="/login">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Kembali ke Halaman Masuk
            </Link>
          </Button>
        </CardContent>
      ) : (
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <CardContent className="space-y-4">
            {errorMsg ? (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
                {errorMsg}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="email">Alamat Email Guru</Label>
              <Input
                id="email"
                type="email"
                placeholder="nama@ams-school.sch.id"
                {...form.register("email")}
              />
              {form.formState.errors.email ? (
                <p className="text-xs text-destructive">
                  {form.formState.errors.email.message}
                </p>
              ) : null}
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-3 pt-2">
            <Button
              type="submit"
              className="w-full"
              disabled={form.formState.isSubmitting}
            >
              {form.formState.isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Memeriksa data guru...
                </>
              ) : (
                "Verifikasi Data Guru & Kirim Reset"
              )}
            </Button>
            <Link
              href="/login"
              className="inline-flex items-center text-xs text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="mr-1 h-3.5 w-3.5" />
              Kembali ke halaman masuk
            </Link>
          </CardFooter>
        </form>
      )}
    </Card>
  );
}
