import type { PoolClient } from 'pg';
import { ensureOjtSemesterForPeriod } from '../academic/ojt-semester-link';
import { invalid } from '../students/student.validation';
import { currentScoringPeriod } from './scoring.repository';

// EvaluatedAt is a timestamp WITHOUT time zone. Store the Vietnam wall clock
// explicitly so the scoring date does not depend on the Node/Postgres timezone.
export async function scoringInstant(c: PoolClient): Promise<string> {
  const row = await currentScoringPeriod(c);
  if (!row) throw invalid('Không tìm thấy học kỳ tại thời điểm gửi điểm. Vui lòng kiểm tra lịch học kỳ.', 409, 'SCORING_SEMESTER_NOT_FOUND');
  // A calendar semester may not yet have been used for recruitment.
  await ensureOjtSemesterForPeriod(c, row.AcademicPeriodID);
  return row.EvaluatedAt;
}

// Reads and publication must resolve the SAME semester from the saved scoring
// date, never from today's date or a future recruitment/assignment semester.
