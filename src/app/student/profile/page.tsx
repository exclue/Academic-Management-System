import Link from "next/link";
import { ArrowRight, Award, ShieldCheck } from "lucide-react";
import { requireStudent } from "@/lib/session";
import { prisma } from "@/lib/db";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/status-badge";
import { ProfilePhotoUploader } from "@/components/shared/profile-photo-uploader";
import { ProfilePasswordForm } from "@/components/shared/profile-password-form";
import { StudentProfileForm } from "@/components/student/student-profile-form";

export default async function StudentProfilePage() {
  const { user, student } = await requireStudent();

  const [fullStudent, teachers, classroomInfo] = await Promise.all([
    prisma.student.findUnique({
      where: { id: student.id },
      include: {
        achievements: { orderBy: { achievedAt: "desc" }, take: 5 },
      },
    }),
    student.classroomId
      ? prisma.teacherAssignment.findMany({
          where: { classroomId: student.classroomId, isActive: true },
          include: {
            teacher: { include: { user: { select: { name: true } } } },
            subject: { select: { name: true } },
          },
        })
      : [],
    student.classroomId
      ? prisma.classroom.findUnique({
          where: { id: student.classroomId },
          select: {
            name: true,
            homeroomTeacher: {
              select: {
                id: true,
                user: { select: { name: true } },
              },
            },
          },
        })
      : null,
  ]);

  const homeroomTeacher = classroomInfo?.homeroomTeacher ?? null;

  const uniqueTeachers = new Map<
    string,
    { id: string; name: string; subjects: string[]; isHomeroom: boolean }
  >();
  if (homeroomTeacher) {
    uniqueTeachers.set(homeroomTeacher.id, {
      id: homeroomTeacher.id,
      name: homeroomTeacher.user.name,
      subjects: [],
      isHomeroom: true,
    });
  }
  for (const ta of teachers) {
    const existing = uniqueTeachers.get(ta.teacherId);
    if (existing) {
      if (!existing.subjects.includes(ta.subject.name)) {
        existing.subjects.push(ta.subject.name);
      }
    } else {
      uniqueTeachers.set(ta.teacherId, {
        id: ta.teacherId,
        name: ta.teacher.user.name,
        subjects: [ta.subject.name],
        isHomeroom: false,
      });
    }
  }

  return (
    <div className="space-y-6">
      <ProfilePhotoUploader
        name={user.name}
        currentImage={user.image}
      />
      <StudentProfileForm
        identitySummary={{
          email: user.email,
          nis: student.nis,
          nisn: student.nisn,
          classroom: student.classroom?.name ?? `Tingkat ${student.gradeLevel.code}`,
          major: student.major.name,
          cohortYear: student.cohortYear,
          homeroomTeacherName: homeroomTeacher?.user.name ?? null,
        }}
        initial={{
          name: user.name,
          birthPlace: fullStudent?.birthPlace ?? "",
          birthDate: fullStudent?.birthDate
            ? fullStudent.birthDate.toISOString().slice(0, 10)
            : "",
          phone: fullStudent?.phone ?? "",
          address: fullStudent?.address ?? "",
          bio: fullStudent?.bio ?? "",
          interests: fullStudent?.interests ?? "",
          skills: fullStudent?.skills ?? "",
        }}
      />

      <ProfilePasswordForm roleLabel="Siswa" />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">
                Pencapaian Non-Akademik
              </CardTitle>
              <CardDescription>
                Dapat dilihat oleh guru pengajar Anda
              </CardDescription>
            </div>
            <Button asChild size="sm" variant="outline">
              <Link href="/student/achievements">Kelola</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {!fullStudent || fullStudent.achievements.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Belum ada pencapaian dicatat.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {fullStudent.achievements.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between py-2.5 text-sm"
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <Award className="h-4 w-4 text-primary" />
                      {a.title}
                    </span>
                    <StatusBadge value={a.verificationStatus} />
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Wali Kelas &amp; Guru Pengajar
            </CardTitle>
            <CardDescription>
              Anda dapat melihat profil Wali Kelas dan guru yang mengajar di kelas
              Anda
            </CardDescription>
          </CardHeader>
          <CardContent>
            {uniqueTeachers.size === 0 ? (
              <p className="text-sm text-muted-foreground">
                Belum ada wali kelas atau guru pengajar yang ditetapkan untuk
                kelas Anda.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {Array.from(uniqueTeachers.values()).map((t) => (
                  <Link
                    key={t.id}
                    href={`/student/teachers/${t.id}`}
                    className="flex items-center justify-between py-2.5 text-sm hover:opacity-80"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium">{t.name}</p>
                        {t.isHomeroom && (
                          <Badge variant="secondary" className="gap-1 text-[11px]">
                            <ShieldCheck className="h-3 w-3 text-primary" />
                            Wali Kelas
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {t.subjects.length > 0
                          ? t.subjects.join(", ")
                          : "Wali Kelas Binaan"}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 text-muted-foreground" />
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
