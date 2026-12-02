"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, GraduationCap, Loader2, Shield } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { loginSchema } from "@/schemas";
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
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type StaffLoginValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"student" | "staff">("student");
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  // Student NIS login state
  const [nis, setNis] = useState("");
  const [studentPassword, setStudentPassword] = useState("");
  const [studentRemember, setStudentRemember] = useState(true);
  const [studentSubmitting, setStudentSubmitting] = useState(false);

  // Teacher / Super Admin Email login form
  const form = useForm<StaffLoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "", rememberMe: true },
  });

  async function onStudentSubmit(e: React.FormEvent) {
    e.preventDefault();
    setServerError(null);
    const trimmedNis = nis.trim();
    if (!trimmedNis) {
      setServerError("Masukkan NIS Anda");
      return;
    }
    if (!studentPassword) {
      setServerError("Password wajib diisi");
      return;
    }

    setStudentSubmitting(true);
    try {
      const res = await fetch("/api/auth/student-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nis: trimmedNis,
          password: studentPassword,
          rememberMe: studentRemember,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        user?: { mustChangePassword?: boolean };
      };

      if (!res.ok) {
        const msg = body.error ?? "NIS atau password tidak sesuai";
        setServerError(msg);
        toast.error(msg);
        return;
      }

      if (body.user?.mustChangePassword) {
        toast.info("Silakan ganti password sementara Anda sebelum melanjutkan.");
        router.push("/change-password");
        router.refresh();
        return;
      }

      toast.success("Berhasil masuk ke Portal Siswa");
      router.push("/student/dashboard");
      router.refresh();
    } finally {
      setStudentSubmitting(false);
    }
  }

  async function onStaffSubmit(values: StaffLoginValues) {
    setServerError(null);
    const res = await fetch("/api/auth/staff-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: values.email,
        password: values.password,
        rememberMe: values.rememberMe ?? true,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      user?: { role?: string; mustChangePassword?: boolean };
    };

    if (!res.ok) {
      const msg = data.error || "Email atau password tidak sesuai";
      setServerError(msg);
      toast.error(msg);
      return;
    }

    const user = data.user;

    if (user?.mustChangePassword) {
      toast.info("Silakan ganti password sementara Anda sebelum melanjutkan.");
      router.push("/change-password");
      router.refresh();
      return;
    }

    toast.success("Berhasil masuk ke sistem");
    if (user?.role === "SUPER_ADMIN") {
      router.push("/admin/dashboard");
    } else if (user?.role === "TEACHER") {
      router.push("/teacher/dashboard");
    } else {
      router.push("/student/dashboard");
    }
    router.refresh();
  }

  return (
    <Card className="border-border shadow-xs">
      <CardHeader className="space-y-1">
        <CardTitle className="text-xl font-semibold">Masuk ke Portal</CardTitle>
        <CardDescription>
          Siswa masuk menggunakan NIS; Guru &amp; Super Admin masuk menggunakan
          email sekolah.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {serverError ? (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
            {serverError}
          </div>
        ) : null}

        <Tabs
          value={mode}
          onValueChange={(v) => {
            setMode(v as "student" | "staff");
            setServerError(null);
          }}
        >
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="student" className="gap-1.5">
              <GraduationCap className="h-3.5 w-3.5" />
              Siswa (NIS)
            </TabsTrigger>
            <TabsTrigger value="staff" className="gap-1.5">
              <Shield className="h-3.5 w-3.5" />
              Guru / Admin
            </TabsTrigger>
          </TabsList>

          {/* Student NIS-Only Login */}
          <TabsContent value="student" className="mt-4">
            <form onSubmit={onStudentSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="nis">Nomor Induk Siswa (NIS)</Label>
                <Input
                  id="nis"
                  inputMode="numeric"
                  placeholder="Contoh: 12677"
                  autoComplete="username"
                  value={nis}
                  onChange={(e) => setNis(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="student-password">Password</Label>
                  <span className="text-[11px] text-muted-foreground">
                    Lupa password? Hubungi Super Admin
                  </span>
                </div>
                <div className="relative">
                  <Input
                    id="student-password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Masukkan password"
                    autoComplete="current-password"
                    className="pr-10"
                    value={studentPassword}
                    onChange={(e) => setStudentPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Sembunyikan" : "Tampilkan"}
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Checkbox
                  id="studentRemember"
                  checked={studentRemember}
                  onCheckedChange={(c) => setStudentRemember(c === true)}
                />
                <Label
                  htmlFor="studentRemember"
                  className="text-sm font-normal text-muted-foreground cursor-pointer"
                >
                  Ingat sesi pada perangkat ini
                </Label>
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={studentSubmitting}
              >
                {studentSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Memverifikasi...
                  </>
                ) : (
                  "Masuk dengan NIS"
                )}
              </Button>
            </form>
          </TabsContent>

          {/* Teacher / Admin Email Login */}
          <TabsContent value="staff" className="mt-4">
            <form onSubmit={form.handleSubmit(onStaffSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">Alamat Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="nama@ams-school.sch.id"
                  autoComplete="email"
                  {...form.register("email")}
                />
                {form.formState.errors.email ? (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.email.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="staff-password">Password</Label>
                  <Link
                    href="/forgot-password"
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Lupa password?
                  </Link>
                </div>
                <div className="relative">
                  <Input
                    id="staff-password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Masukkan password"
                    autoComplete="current-password"
                    className="pr-10"
                    {...form.register("password")}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Sembunyikan" : "Tampilkan"}
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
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

              <div className="flex items-center gap-2">
                <Checkbox
                  id="rememberMe"
                  checked={form.watch("rememberMe")}
                  onCheckedChange={(c) => form.setValue("rememberMe", c === true)}
                />
                <Label
                  htmlFor="rememberMe"
                  className="text-sm font-normal text-muted-foreground cursor-pointer"
                >
                  Ingat sesi pada perangkat ini
                </Label>
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={form.formState.isSubmitting}
              >
                {form.formState.isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Memverifikasi...
                  </>
                ) : (
                  "Masuk"
                )}
              </Button>
            </form>
          </TabsContent>
        </Tabs>
      </CardContent>

      <CardFooter className="flex flex-col gap-3 pt-0">
        <p className="text-center text-xs text-muted-foreground">
          Guru baru?{" "}
          <Link
            href="/register"
            className="font-medium text-primary hover:underline"
          >
            Ajukan Pendaftaran Akun Guru
          </Link>
        </p>
      </CardFooter>
    </Card>
  );
}
