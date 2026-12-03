import { requireTeacher } from "@/lib/session";
import { prisma } from "@/lib/db";
import {
  GradebookWorkspace,
  type GradebookEntry,
} from "@/components/teacher/gradebook-workspace";

export default async function TeacherGradebookPage() {
  const { teacher } = await requireTeacher();

  const [teacherAssignments, semesters, assignments, setting] =
    await Promise.all([
      prisma.teacherAssignment.findMany({
        where: {
          teacherId: teacher.id,
          isActive: true,
          academicYear: { isCurrent: true },
          classroom: { isActive: true },
        },
        include: {
          subject: { select: { id: true, name: true } },
          classroom: {
            include: {
              students: {
                where: { status: "ACTIVE" },
                include: { user: { select: { name: true } } },
              },
            },
          },
          academicYear: { select: { id: true, name: true } },
        },
      }),
      prisma.semester.findMany({
        orderBy: [{ academicYear: { startDate: "desc" } }, { number: "asc" }],
      }),
      // Satu query untuk semua tugas guru (menghindari query berulang per kelas)
      prisma.assignment.findMany({
        where: { teacherId: teacher.id, status: { not: "DRAFT" } },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          title: true,
          maxScore: true,
          weight: true,
          subjectId: true,
          semesterId: true,
          classes: { select: { classroomId: true } },
          grades: { select: { studentId: true, finalScore: true } },
        },
      }),
      prisma.schoolSetting.findUnique({ where: { id: "default" } }),
    ]);

  const books: GradebookEntry[] = [];

  for (const ta of teacherAssignments) {
    const yearSemesters = semesters.filter(
      (s) => s.academicYearId === ta.academicYearId
    );
    const studentIds = new Set(ta.classroom.students.map((s) => s.id));
    const students = [...ta.classroom.students]
      .sort((a, b) =>
        a.user.name.localeCompare(b.user.name, "id", { sensitivity: "base" })
      )
      .map((st) => ({ id: st.id, nis: st.nis, name: st.user.name }));

    for (const sem of yearSemesters) {
      const asgs = assignments.filter(
        (a) =>
          a.subjectId === ta.subjectId &&
          a.semesterId === sem.id &&
          a.classes.some((c) => c.classroomId === ta.classroomId)
      );
      const gradeMap: Record<string, Record<string, number>> = {};
      for (const asg of asgs) {
        for (const g of asg.grades) {
          if (!studentIds.has(g.studentId)) continue;
          (gradeMap[g.studentId] ??= {})[asg.id] = g.finalScore;
        }
      }
      books.push({
        teachingKey: `${ta.id}:${sem.id}`,
        subjectId: ta.subjectId,
        subjectName: ta.subject.name,
        classroomId: ta.classroomId,
        classroomName: ta.classroom.name,
        semesterId: sem.id,
        semesterLabel: `${ta.academicYear.name} Sem ${sem.name}`,
        isCurrentSemester: sem.isCurrent,
        students,
        assignments: asgs.map((a) => ({
          id: a.id,
          title: a.title,
          maxScore: a.maxScore,
          weight: a.weight,
        })),
        grades: gradeMap,
      });
    }
  }

  return (
    <GradebookWorkspace
      books={books}
      passingGrade={setting?.passingGrade ?? 75}
    />
  );
}
