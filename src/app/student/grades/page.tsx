import { requireStudent } from "@/lib/session";
import { getStudentGradebookData } from "@/services/student-queries";
import {
  StudentGradesBook,
  type StudentGradeItem,
  type StudentSubjectBook,
} from "@/components/student/grades-book";

export default async function StudentGradesPage() {
  const { student } = await requireStudent();
  const data = await getStudentGradebookData(student.id, student.classroomId);

  const uniqueSubjects = new Map<string, StudentSubjectBook>();
  for (const ta of data.taughtSubjects) {
    uniqueSubjects.set(ta.subject.id, {
      subjectId: ta.subject.id,
      subjectCode: ta.subject.code,
      subjectName: ta.subject.name,
      teacherName: ta.teacher.user.name,
    });
  }
  for (const g of data.allStudentGrades) {
    if (!uniqueSubjects.has(g.subject.id)) {
      uniqueSubjects.set(g.subject.id, {
        subjectId: g.subject.id,
        subjectCode: g.subject.code,
        subjectName: g.subject.name,
        teacherName: null,
      });
    }
  }

  const gradeItems: StudentGradeItem[] = data.allStudentGrades.map((g) => ({
    id: g.id,
    subjectId: g.subjectId,
    semesterId: g.semesterId,
    assignmentTitle:
      g.assignment?.title ?? g.assignmentTitle ?? "Tugas (Guru Dihapus)",
    assignmentType:
      g.assignment?.assignmentType ?? g.assignmentType ?? "HOMEWORK",
    maxScore: g.assignment?.maxScore ?? g.assignmentMaxScore ?? 100,
    weight: g.assignment?.weight ?? g.assignmentWeight ?? 1.0,
    finalScore: g.finalScore,
    feedback: g.feedback,
  }));

  return (
    <StudentGradesBook
      subjects={Array.from(uniqueSubjects.values())}
      grades={gradeItems}
      semesters={data.semesters.map((s) => ({
        id: s.id,
        label: `${s.academicYear.name} — Semester ${s.name}`,
        isCurrent: s.isCurrent,
      }))}
    />
  );
}
