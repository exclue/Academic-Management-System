import { requireTeacher } from "@/lib/session";
import { prisma } from "@/lib/db";
import {
  GradebookWorkspace,
  type GradebookEntry,
} from "@/components/teacher/gradebook-workspace";

export default async function TeacherGradebookPage() {
  const { teacher } = await requireTeacher();

  const [teacherAssignments, semesters] = await Promise.all([
    prisma.teacherAssignment.findMany({
      where: { teacherId: teacher.id, isActive: true },
      include: {
        subject: { select: { id: true, name: true } },
        classroom: {
          include: {
            students: {
              where: { status: "ACTIVE" },
              orderBy: { user: { name: "asc" } },
              include: { user: { select: { name: true } } },
            },
          },
        },
        academicYear: { select: { id: true, name: true } },
      },
    }),
    prisma.semester.findMany({
      orderBy: [{ academicYear: { startDate: "desc" } }, { number: "asc" }],
      include: { academicYear: { select: { id: true, name: true } } },
    }),
  ]);

  const books: GradebookEntry[] = [];

  for (const ta of teacherAssignments) {
    const yearSemesters = semesters.filter(
      (s) => s.academicYearId === ta.academicYearId
    );
    for (const sem of yearSemesters) {
      const assignments = await prisma.assignment.findMany({
        where: {
          teacherId: teacher.id,
          subjectId: ta.subjectId,
          semesterId: sem.id,
          classes: { some: { classroomId: ta.classroomId } },
        },
        orderBy: { createdAt: "asc" },
        include: {
          grades: {
            where: {
              student: { classroomId: ta.classroomId },
            },
            select: { studentId: true, finalScore: true },
          },
        },
      });

      const gradeMap: Record<string, Record<string, number>> = {};
      for (const asg of assignments) {
        for (const g of asg.grades) {
          if (!gradeMap[g.studentId]) gradeMap[g.studentId] = {};
          gradeMap[g.studentId]![asg.id] = g.finalScore;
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
        students: [...ta.classroom.students]
          .sort((a, b) =>
            a.user.name.localeCompare(b.user.name, "id", {
              sensitivity: "base",
            })
          )
          .map((st) => ({
            id: st.id,
            nis: st.nis,
            name: st.user.name,
          })),
        assignments: assignments.map((a) => ({
          id: a.id,
          title: a.title,
          maxScore: a.maxScore,
          weight: a.weight,
        })),
        grades: gradeMap,
      });
    }
  }

  return <GradebookWorkspace books={books} />;
}
