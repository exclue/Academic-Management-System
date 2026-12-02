"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { updateSchoolSettingsAction } from "@/services/admin-actions";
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

export function SchoolSettingsForm({
  initial,
}: {
  initial: {
    schoolName: string;
    schoolAddress: string;
    schoolPhone: string;
    schoolEmail: string;
    passingGrade: number;
    latePenaltyDefault: number;
    retentionDays: number;
    gradingWeights: Record<string, number>;
  };
}) {
  const [isPending, startTransition] = useTransition();
  const [form, setForm] = useState(initial);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateSchoolSettingsAction(form);
      if (!res.success) {
        toast.error(res.error ?? "Gagal menyimpan pengaturan sekolah");
        return;
      }
      toast.success("Pengaturan sekolah disimpan");
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Konfigurasi Institusi &amp; Akademik</CardTitle>
        <CardDescription>
          Atur identitas sekolah, KKM, potongan keterlambatan default, retensi
          data, dan bobot penilaian.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Nama Sekolah</Label>
              <Input
                value={form.schoolName}
                onChange={(e) =>
                  setForm({ ...form, schoolName: e.target.value })
                }
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Email Sekolah</Label>
              <Input
                value={form.schoolEmail}
                onChange={(e) =>
                  setForm({ ...form, schoolEmail: e.target.value })
                }
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Alamat Sekolah</Label>
              <Input
                value={form.schoolAddress}
                onChange={(e) =>
                  setForm({ ...form, schoolAddress: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Nomor Telepon</Label>
              <Input
                value={form.schoolPhone}
                onChange={(e) =>
                  setForm({ ...form, schoolPhone: e.target.value })
                }
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>KKM / Passing Grade</Label>
              <Input
                type="number"
                value={form.passingGrade}
                onChange={(e) =>
                  setForm({ ...form, passingGrade: Number(e.target.value) })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Potongan Terlambat Default (%)</Label>
              <Input
                type="number"
                value={form.latePenaltyDefault}
                onChange={(e) =>
                  setForm({
                    ...form,
                    latePenaltyDefault: Number(e.target.value),
                  })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Retensi Arsip (Hari)</Label>
              <Input
                type="number"
                value={form.retentionDays}
                onChange={(e) =>
                  setForm({ ...form, retentionDays: Number(e.target.value) })
                }
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-border pt-4">
            <Label>Bobot Kategori Penilaian (Referensi Sekolah)</Label>
            <div className="grid gap-3 sm:grid-cols-5">
              {Object.entries(form.gradingWeights).map(([key, val]) => (
                <div key={key} className="space-y-1">
                  <Label className="text-xs text-muted-foreground">{key}</Label>
                  <Input
                    type="number"
                    step="0.05"
                    value={val}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        gradingWeights: {
                          ...form.gradingWeights,
                          [key]: Number(e.target.value),
                        },
                      })
                    }
                  />
                </div>
              ))}
            </div>
          </div>

          <Button type="submit" disabled={isPending}>
            {isPending ? "Menyimpan..." : "Simpan Pengaturan"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
