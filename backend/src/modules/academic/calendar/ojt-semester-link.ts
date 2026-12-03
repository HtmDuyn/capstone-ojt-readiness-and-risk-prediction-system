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
