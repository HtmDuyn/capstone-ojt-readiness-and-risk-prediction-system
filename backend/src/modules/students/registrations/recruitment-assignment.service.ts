import type { PoolClient } from 'pg';
import { findStudentRecruitmentAssignment } from './recruitment-assignment.repository';

// Read the same computed assignment as Academic/QHDN, even before the student applies.
export async function studentRecruitmentAssignment(c: PoolClient, studentId: number) {
  return (await findStudentRecruitmentAssignment(c, [studentId])).rows[0] ?? null;
}
