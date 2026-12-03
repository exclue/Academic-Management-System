import { requireTeacher } from "@/lib/session";
import { prisma } from "@/lib/db";
import { ProfilePhotoUploader } from "@/components/shared/profile-photo-uploader";
import { ProfilePasswordForm } from "@/components/shared/profile-password-form";
import { TeacherProfileForm } from "@/components/teacher/teacher-profile-form";

export default async function TeacherProfilePage() {
  const { user, teacher } = await requireTeacher();

  const fullTeacher = await prisma.teacher.findUnique({
    where: { id: teacher.id },
    include: {
      homeroomClasses: {
        where: { isActive: true, academicYear: { isCurrent: true } },
        orderBy: { name: "asc" },
        select: {
          name: true,
          academicYear: { select: { name: true } },
        },
      },
      teacherAssignments: {
        where: {
          isActive: true,
          academicYear: { isCurrent: true },
          classroom: { isActive: true },
        },
        include: {
          subject: { select: { name: true } },
          classroom: { select: { name: true } },
        },
      },
    },
  });

  const assignedSummary =
    fullTeacher?.teacherAssignments
      .map((ta) => `${ta.subject.name} (${ta.classroom.name})`)
      .join(", ") ?? "";

  const homeroomClasses =
    fullTeacher?.homeroomClasses.map((hc) => ({
      name: hc.name,
      academicYearName: hc.academicYear.name,
    })) ?? [];

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <ProfilePhotoUploader name={user.name} currentImage={user.image} />
      <TeacherProfileForm
        email={user.email}
        assignedSummary={assignedSummary}
        homeroomClasses={homeroomClasses}
        initial={{
          name: user.name,
          nip: fullTeacher?.nip ?? "",
          nuptk: fullTeacher?.nuptk ?? "",
          phone: fullTeacher?.phone ?? "",
          lastEducation: fullTeacher?.lastEducation ?? "",
          yearsExperience: fullTeacher?.yearsExperience ?? 0,
          bio: fullTeacher?.bio ?? "",
        }}
      />
      <ProfilePasswordForm roleLabel="Guru" />
    </div>
  );
}
