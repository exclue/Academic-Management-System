"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { updateStudentProfileAction } from "@/services/student-actions";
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

export function StudentProfileForm({
  identitySummary,
  initial,
}: {
  identitySummary: {
    email: string;
    nis: string;
    nisn: string | null;
    classroom: string;
    major: string;
    cohortYear: number;
    homeroomTeacherName?: string | null;
  };
  initial: {
    name: string;
    birthPlace: string;
    birthDate: string;
    phone: string;
    address: string;
    bio: string;
    interests: string;
    skills: string;
  };
}) {
  const [isPending, startTransition] = useTransition();
  const [form, setForm] = useState(initial);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateStudentProfileAction(form);
      if (!res.success) {
        toast.error(res.error ?? "Gagal memperbarui profil");
        return;
      }
      toast.success("Profil siswa diperbarui");
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Profil Pribadi Siswa</CardTitle>
        <CardDescription>
          NIS {identitySummary.nis}
          {identitySummary.nisn ? ` · NISN ${identitySummary.nisn}` : ""} &middot;{" "}
          {identitySummary.classroom} &middot; {identitySummary.major} (Angkatan{" "}
          {identitySummary.cohortYear})
          {identitySummary.homeroomTeacherName
            ? ` · Wali Kelas: ${identitySummary.homeroomTeacherName}`
            : ""}
          . Profil ini bersifat privat.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>NIS (untuk Login Portal)</Label>
              <Input value={identitySummary.nis} disabled className="font-mono" />
            </div>
            <div className="space-y-1.5">
              <Label>Nama Lengkap</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Tempat Lahir</Label>
              <Input
                value={form.birthPlace}
                onChange={(e) =>
                  setForm({ ...form, birthPlace: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Tanggal Lahir</Label>
              <Input
                type="date"
                value={form.birthDate}
                onChange={(e) =>
                  setForm({ ...form, birthDate: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Nomor Telepon</Label>
              <Input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Alamat</Label>
            <Input
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Minat</Label>
              <Input
                value={form.interests}
                onChange={(e) =>
                  setForm({ ...form, interests: e.target.value })
                }
                placeholder="Web Dev, Desain, Musik..."
              />
            </div>
            <div className="space-y-1.5">
              <Label>Keahlian</Label>
              <Input
                value={form.skills}
                onChange={(e) => setForm({ ...form, skills: e.target.value })}
                placeholder="TypeScript, Figma, Public Speaking..."
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Deskripsi Diri</Label>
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
