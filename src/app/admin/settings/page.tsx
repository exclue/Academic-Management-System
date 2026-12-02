import { requireSuperAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { SchoolSettingsForm } from "@/components/admin/school-settings-form";

export default async function AdminSettingsPage() {
  await requireSuperAdmin();

  const settings = await prisma.schoolSetting.findUnique({
    where: { id: "default" },
  });

  const weights =
    (settings?.gradingWeights as Record<string, number> | null) ?? {
      HOMEWORK: 0.2,
      QUIZ: 0.2,
      PROJECT: 0.25,
      EXAM: 0.25,
      PRACTICE: 0.1,
    };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Pengaturan Sekolah &amp; Sistem
        </h1>
        <p className="text-sm text-muted-foreground">
          Konfigurasi identitas sekolah, aturan penilaian, dan kebijakan
          retensi data.
        </p>
      </div>

      <SchoolSettingsForm
        initial={{
          schoolName: settings?.schoolName ?? "SMK Negeri Akademik Nusantara",
          schoolAddress: settings?.schoolAddress ?? "",
          schoolPhone: settings?.schoolPhone ?? "",
          schoolEmail: settings?.schoolEmail ?? "",
          passingGrade: settings?.passingGrade ?? 75,
          latePenaltyDefault: settings?.latePenaltyDefault ?? 10,
          retentionDays: settings?.retentionDays ?? 365,
          gradingWeights: weights,
        }}
      />
    </div>
  );
}
