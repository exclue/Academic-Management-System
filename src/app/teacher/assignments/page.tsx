import { requireTeacher } from "@/lib/session";
import { getTeacherAssignmentOverview } from "@/services/teacher-queries";
import { TeacherAssignmentsList } from "@/components/teacher/teacher-assignments-list";

export default async function TeacherAssignmentsPage() {
  const { teacher } = await requireTeacher();
  const assignments = await getTeacherAssignmentOverview(teacher.id);
  return <TeacherAssignmentsList assignments={assignments} />;
}
