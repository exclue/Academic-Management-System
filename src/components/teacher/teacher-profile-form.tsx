"use client";

import { useState, useTransition } from "react";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { updateTeacherProfileAction } from "@/services/teacher-actions";
import { Badge } from "@/components/ui/badge";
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
import { Textarea } from "@/components/ui/textarea";

export function TeacherProfileForm({
  email,
  assignedSummary,
  homeroomClasses = [],
  initial,
}: {
  email: string;
  assignedSummary: string;
  homeroomClasses?: Array<{ name: string; academicYearName: string }>;
  initial: {
    name: string;
    nip: string;
    nuptk: string;
    phone: string;
    lastEducation: string;
    yearsExperience: number;
    bio: string;
  };
}) {
  const [isPending, startTransition] = useTransition();
  const [form, setForm] = useState(initial);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateTeacherProfileAction(form);
      if (!res.success) {
        toast.error(res.error ?? "Gagal memperbarui profil");
        return;
      }
      toast.success("Profil guru diperbarui");
    });
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle>Profil Guru</CardTitle>
          {homeroomClasses.map((hc) => (
            <Badge key={hc.name} variant="secondary" className="gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" />
              Wali Kelas {hc.name}
            </Badge>
          ))}
        </div>
        <CardDescription>
          Mata pelajaran &amp; kelas mengajar ({assignedSummary || "Belum ditetapkan"})
          {homeroomClasses.length > 0
            ? ` · Wali Kelas: ${homeroomClasses.map((hc) => `${hc.name} (TA ${hc.academicYearName})`).join(", ")}`
            : ""}
          . Penugasan ini dikelola oleh Super Admin.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input value={email} disabled />
            </div>
            <div className="space-y-1.5">
              <Label>Nama Lengkap &amp; Gelar</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>NIP (opsional)</Label>
              <Input
                value={form.nip}
                onChange={(e) => setForm({ ...form, nip: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>NUPTK (opsional)</Label>
              <Input
                value={form.nuptk}
                onChange={(e) => setForm({ ...form, nuptk: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Telepon</Label>
              <Input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Pendidikan Terakhir</Label>
              <Input
                value={form.lastEducation}
                onChange={(e) =>
                  setForm({ ...form, lastEducation: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Pengalaman Mengajar (tahun)</Label>
              <Input
                type="number"
                min={0}
                value={form.yearsExperience}
                onChange={(e) =>
                  setForm({
                    ...form,
                    yearsExperience: Number(e.target.value),
                  })
                }
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Deskripsi Profesional</Label>
            <Textarea
              rows={3}
              value={form.bio}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
            />
          </div>

          <Button type="submit" disabled={isPending}>
            {isPending ? "Menyimpan..." : "Simpan Profil"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
