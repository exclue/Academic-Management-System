"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { teacherRegisterSchema } from "@/schemas";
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
import { Textarea } from "@/components/ui/textarea";

type RegisterValues = z.infer<typeof teacherRegisterSchema>;

export default function TeacherRegisterPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<RegisterValues>({
    resolver: zodResolver(teacherRegisterSchema),
    defaultValues: {
      name: "",
      email: "",
      nipOrNuptk: "",
      requestedSubjects: "",
      lastEducation: "",
      phone: "",
      notes: "",
      password: "",
      confirmPassword: "",
    },
  });

  async function onSubmit(values: RegisterValues) {
    setServerError(null);
    const res = await fetch("/api/teacher-register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });

    const data = (await res.json()) as { error?: string; message?: string };
    if (!res.ok) {
      const msg = data.error ?? "Gagal mengirim pendaftaran";
      setServerError(msg);
      toast.error(msg);
      return;
    }

    setSubmitted(true);
    toast.success("Pendaftaran guru berhasil dikirim!");
  }

  if (submitted) {
    return (
      <Card className="border-border shadow-xs">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-accent text-primary">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <CardTitle className="text-xl">Menunggu Persetujuan Admin</CardTitle>
          <CardDescription>
            Pendaftaran akun guru Anda berstatus <strong>Pending</strong>. Anda
            dapat masuk setelah Super Admin menyetujui pendaftaran dan
            menetapkan kelas mengajar Anda.
          </CardDescription>
        </CardHeader>
        <CardFooter>
          <Button asChild className="w-full" variant="outline">
            <Link href="/login">Kembali ke Halaman Masuk</Link>
          </Button>
        </CardFooter>
      </Card>
    );
  }

  return (
    <Card className="border-border shadow-xs">
      <CardHeader className="space-y-1">
        <CardTitle className="text-xl font-semibold">
          Pendaftaran Mandiri Guru
        </CardTitle>
        <CardDescription>
          Khusus tenaga pendidik. Akun siswa dibuat langsung oleh Super Admin
          sekolah.
        </CardDescription>
      </CardHeader>
      <form onSubmit={form.handleSubmit(onSubmit)}>
        <CardContent className="space-y-3.5">
          {serverError ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
              {serverError}
            </div>
          ) : null}

          <div className="space-y-1">
            <Label htmlFor="t-name">Nama Lengkap &amp; Gelar</Label>
            <Input
              id="t-name"
              placeholder="Contoh: Siti Aminah, M.Pd."
              {...form.register("name")}
            />
            {form.formState.errors.name ? (
              <p className="text-xs text-destructive">
                {form.formState.errors.name.message}
              </p>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="t-email">Email Sekolah</Label>
              <Input
                id="t-email"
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

            <div className="space-y-1">
              <Label htmlFor="t-nip">NIP / NUPTK (opsional)</Label>
              <Input
                id="t-nip"
                placeholder="Nomor identitas pegawai"
                {...form.register("nipOrNuptk")}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="t-edu">Pendidikan Terakhir</Label>
              <Input
                id="t-edu"
                placeholder="Contoh: S1 Pendidikan"
                {...form.register("lastEducation")}
              />
              {form.formState.errors.lastEducation ? (
                <p className="text-xs text-destructive">
                  {form.formState.errors.lastEducation.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1">
              <Label htmlFor="t-phone">Nomor Telepon</Label>
              <Input
                id="t-phone"
                placeholder="08xxxxxxxxxx"
                {...form.register("phone")}
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="t-subj">Mata Pelajaran yang Diajarkan</Label>
            <Input
              id="t-subj"
              placeholder="Contoh: Matematika, Pemrograman Web"
              {...form.register("requestedSubjects")}
            />
            {form.formState.errors.requestedSubjects ? (
              <p className="text-xs text-destructive">
                {form.formState.errors.requestedSubjects.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1">
            <Label htmlFor="t-notes">Catatan Tambahan (opsional)</Label>
            <Textarea
              id="t-notes"
              rows={2}
              placeholder="Pengalaman mengajar atau kelas yang biasa diampu..."
              {...form.register("notes")}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="t-pass">Password</Label>
              <div className="relative">
                <Input
                  id="t-pass"
                  type={showPassword ? "text" : "password"}
                  placeholder="Min. 8 karakter"
                  className="pr-9"
                  {...form.register("password")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              {form.formState.errors.password ? (
                <p className="text-xs text-destructive">
                  {form.formState.errors.password.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1">
              <Label htmlFor="t-conf">Konfirmasi Password</Label>
              <Input
                id="t-conf"
                type={showPassword ? "text" : "password"}
                placeholder="Ulangi password"
                {...form.register("confirmPassword")}
              />
              {form.formState.errors.confirmPassword ? (
                <p className="text-xs text-destructive">
                  {form.formState.errors.confirmPassword.message}
                </p>
              ) : null}
            </div>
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
                Mengirim pendaftaran...
              </>
            ) : (
              "Kirim Pendaftaran Guru"
            )}
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            Sudah memiliki akun aktif?{" "}
            <Link href="/login" className="font-medium text-primary hover:underline">
              Masuk di sini
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
