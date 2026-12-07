export const coordinationStudentKey = (student: { id: number; ojtSemesterId: number | null }) =>
  `${student.ojtSemesterId}:${student.id}`;

export function canSelectForCoordination(student: {
  canCoordinate?: boolean; decision?: string; receivedAt?: string; hasAssignment?: boolean;
}) {
  const decision = String(student.decision || "").trim().toUpperCase();
  return student.canCoordinate === true
    && !["ACCEPTED", "ACCEPT", "APPROVED"].includes(decision)
    && !student.receivedAt
    && !student.hasAssignment;
}

export type CoordinationResult = { studentId: number; success: true } | { studentId: number; success: false; message: string };

// Chia danh sách để mỗi giao dịch chỉ giữ khóa học vụ trong thời gian xử lý một nhóm nhỏ.
const placementGroupSize = 10;

export async function coordinateBatch<T extends { id: number }>(
  students: T[], submit: (studentIds: number[]) => Promise<CoordinationResult[]>, onProgress: (completed: number) => void,
) {
  const succeeded: T[] = [];
  const failed: { student: T; error: unknown }[] = [];
  const unique = [...new Map(students.map(student => [student.id, student])).values()];
  for (let start = 0; start < unique.length; start += placementGroupSize) {
    const group = unique.slice(start, start + placementGroupSize);
    try {
      const items = await submit(group.map(student => student.id));
      const byStudent = new Map(items.map(item => [item.studentId, item]));
      for (const student of group) {
        const result = byStudent.get(student.id);
        if (result?.success) succeeded.push(student);
        else failed.push({ student, error: result?.message ?? 'Chưa nhận được kết quả điều phối. Vui lòng thử lại.' });
      }
      onProgress(succeeded.length + failed.length);
    } catch (error) {
      // Giữ nhóm chưa xác nhận và phần chưa gửi để người dùng có thể thử lại.
      for (const student of unique.slice(start)) failed.push({ student, error });
      break;
    }
  }
  return { succeeded, failed };
}
