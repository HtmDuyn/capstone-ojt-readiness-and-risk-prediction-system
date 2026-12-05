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

export async function coordinateBatch<T extends { id: number }>(
  students: T[], submit: (student: T) => Promise<unknown>, onProgress: (completed: number) => void,
) {
  const succeeded: T[] = [];
  const failed: { student: T; error: unknown }[] = [];
  const unique = [...new Map(students.map(student => [student.id, student])).values()];
  // Backend ghi điều phối qua cùng một khóa học vụ. Gửi tuần tự để hạn chế chờ khóa và ghi nhận lỗi từng hồ sơ.
  for (const student of unique) {
    try { await submit(student); succeeded.push(student); }
    catch (error) { failed.push({ student, error }); }
    onProgress(succeeded.length + failed.length);
  }
  return { succeeded, failed };
}
