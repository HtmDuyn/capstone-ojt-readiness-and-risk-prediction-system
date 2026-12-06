import { refreshStudentSemesters } from '../../students/profiles/student-semester.repository';
import type { PoolClient } from 'pg';
import { inputError as academicError } from '../../../shared/errors';
import * as calendarRepo from './calendar-integrity.repository';

export async function validateCalendar(client:PoolClient) {
 if(await calendarRepo.hasInvalidCurriculumStages(client))throw academicError('Curriculum stages must map to regular semesters in chronological order, with stage 0 at entry.',409,'ACADEMIC_CALENDAR_CONFLICT');
 if(await calendarRepo.hasPeriodOutsideYearOrParent(client))throw academicError('Periods must be within their academic year, and Block 3 must be within its parent semester.',409,'ACADEMIC_CALENDAR_CONFLICT');
 if(await calendarRepo.hasBlockThreeBeforeBlockTenEnd(client))throw academicError('Block 3 phải bắt đầu sau ngày kết thúc Block 10.',409,'ACADEMIC_CALENDAR_CONFLICT');
 if(await calendarRepo.hasOverlappingPeriods(client))throw academicError('Only a semester and its own Block 3 may overlap.',409,'ACADEMIC_CALENDAR_CONFLICT');
 if(await calendarRepo.hasOjtOutsideYearOrPeriod(client))throw academicError('OJT dates must be within their academic year and any linked semester.',409,'ACADEMIC_CALENDAR_CONFLICT');
 if(await calendarRepo.hasInvalidCohortEntry(client))throw academicError('Each group must start in a semester on or after its enrollment year.',409,'ACADEMIC_CALENDAR_CONFLICT');
 if(await calendarRepo.hasInvalidStudentPlacement(client))throw academicError('A placement must start in a semester on or after enrollment, and cannot be later than the current specialized semester.',409,'ACADEMIC_CALENDAR_CONFLICT');
}

export async function syncStudentProgress(client:PoolClient,studentIds?:number[]) {
 // Missing both stage-0 and stage-1 history leaves CurrentSemester unknown. Importing results
 // can establish that history and refresh the persisted semester afterwards.
 await calendarRepo.updateStudentProgress(client,studentIds);
 await refreshStudentSemesters(client,studentIds);
}
