import Link from "next/link";
import { GraduationCap, ArrowRight, ShieldCheck } from "lucide-react";
import { requireTeacher } from "@/lib/session";
import { prisma } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/empty-state";
import { SearchableBlock } from "@/components/shared/searchable-block";

export default async function TeacherClassesPage() {
  const { teacher } = await requireTeacher();

  const [assignments, homeroomClassrooms] = await Promise.all([
    prisma.teacherAssignment.findMany({
      where: {
        teacherId: teacher.id,
        isActive: true,
        academicYear: { isCurrent: true },
        classroom: { isActive: true },
      },
      include: {
        subject: { select: { name: true } },
        classroom: {
          include: {
            major: { select: { code: true } },
            _count: { select: { students: true } },
          },
        },
      },
    }),
    prisma.classroom.findMany({
      where: {
        homeroomTeacherId: teacher.id,
        isActive: true,
        academicYear: { isCurrent: true },
      },
      include: {
        major: { select: { code: true } },
        _count: { select: { students: true } },
      },
    }),
  ]);

  const classMap = new Map<
    string,
    {
      id: string;
      name: string;
      majorCode: string;
      studentCount: number;
      subjects: string[];
      isHomeroom: boolean;
    }
  >();

  for (const hc of homeroomClassrooms) {
    classMap.set(hc.id, {
      id: hc.id,
      name: hc.name,
      majorCode: hc.major.code,
      studentCount: hc._count.students,
      subjects: [],
      isHomeroom: true,
    });
  }

  for (const a of assignments) {
    const existing = classMap.get(a.classroom.id);
    if (existing) {
      if (!existing.subjects.includes(a.subject.name)) {
        existing.subjects.push(a.subject.name);
      }
    } else {
      classMap.set(a.classroom.id, {
        id: a.classroom.id,
        name: a.classroom.name,
        majorCode: a.classroom.major.code,
        studentCount: a.classroom._count.students,
        subjects: [a.subject.name],
        isHomeroom: false,
      });
    }
  }

  const classes = Array.from(classMap.values());

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Kelas &amp; Binaan</h1>
        <p className="text-sm text-muted-foreground">
          Lihat daftar siswa dan pencapaian non-akademik pada kelas yang Anda
          ampu sebagai Guru Mapel maupun Wali Kelas. Penetapan struktur kelas
          dikelola oleh Super Admin.
        </p>
      </div>

      {classes.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="Belum ada kelas yang ditugaskan"
          description="Hubungi Super Admin untuk menetapkan mata pelajaran, kelas mengajar, atau peran Wali Kelas Anda."
        />
      ) : (
        <SearchableBlock placeholder="Cari kelas atau mata pelajaran...">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {classes.map((cls) => (
            <div
              key={cls.id}
              data-search={`${cls.name} ${cls.subjects.join(" ")}`}
              className="flex flex-col justify-between rounded-xl border border-border bg-card p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold">{cls.name}</h2>
                  <div className="flex items-center gap-1.5">
                    {cls.isHomeroom && (
                      <Badge className="gap-1">
                        <ShieldCheck className="h-3 w-3" />
                        Wali Kelas
                      </Badge>
                    )}
                    <Badge variant="secondary">{cls.majorCode}</Badge>
                  </div>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {cls.studentCount} siswa aktif
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {cls.subjects.map((s) => (
                    <Badge key={s} variant="outline">
                      {s}
                    </Badge>
                  ))}
                  {cls.subjects.length === 0 && cls.isHomeroom && (
                    <Badge variant="outline">Pembinaan Wali Kelas</Badge>
                  )}
                </div>
              </div>
              <div className="mt-4 border-t border-border pt-3 flex justify-end">
                <Button asChild size="sm" variant="outline">
                  <Link href={`/teacher/classes/${cls.id}`}>
                    Daftar Siswa
                    <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
            </div>
          ))}
        </div>
        </SearchableBlock>
      )}
    </div>
  );
}
