import type { PoolClient } from 'pg';
import { inputError as academicError } from '../../../shared/errors';
import * as academicRepo from '../resources/academic.repository';

// Caller holds the academic-calendar transaction lock. Preserve existing IDs and history.
export async function ensureOjtSemesterForPeriod(c: PoolClient, periodId: number): Promise<number> {
 const period=await academicRepo.ojtLinkedPeriod(c,periodId);
 if (!period || period.Kind!=='SEMESTER') throw academicError('Select an existing regular academic semester.',422,'ACADEMIC_SEMESTER_REQUIRED');
 const existing=await academicRepo.ojtSemesterByPeriod(c,periodId);
 if (existing) return existing.OJTSemesterID;
 return (await academicRepo.createOjtSemesterForPeriod(c,periodId)).OJTSemesterID;
}

export async function ensureNextOjtSemester(c: PoolClient, periodId: number): Promise<number> {
 const {rows:[next]}=await c.query<{AcademicPeriodID:number}>(`
  SELECT upcoming."AcademicPeriodID" FROM "AcademicPeriods" current_period JOIN "AcademicPeriods" upcoming
    ON upcoming."StartDate">current_period."EndDate" AND upcoming."Kind"='SEMESTER'
  WHERE current_period."AcademicPeriodID"=$1 AND upcoming."Status" NOT IN ('CLOSED','ARCHIVED')
  ORDER BY upcoming."StartDate",upcoming."AcademicPeriodID" LIMIT 1`,[periodId]);
 if(!next)throw academicError('Cần có học kỳ chính kế tiếp trong lịch học vụ trước khi mở đợt.',409,'RECRUITMENT_NEXT_SEMESTER_REQUIRED');
 return ensureOjtSemesterForPeriod(c,next.AcademicPeriodID);
}
