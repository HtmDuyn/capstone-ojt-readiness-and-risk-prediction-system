import type { PoolClient } from 'pg';
import { inputError as invalid } from '../../../shared/errors';
import { enumValue,inputObject,requiredText } from '../../../shared/validation/primitives';
import { timestamp } from '../../combo-registration/combo.validation';
import { audit } from '../../system/audit.repository';
import { academicTransaction } from '../academic-transaction.service';
import { actualPeriod,periodBounds } from '../calendar/pathway.service';
import * as comboScheduleRepo from './combo-schedule.repository';

export async function comboSchedule(c:PoolClient,periodId:number,phase:string) {
 const p=await actualPeriod(c,periodId);if((phase==='INITIAL'&&p.Kind!=='SEMESTER')||(phase==='CONFIRMATION'&&p.Kind!=='BLOCK3'))throw invalid('INITIAL must use a regular semester; CONFIRMATION must use its Block 3.',409,'COMBO_PHASE_PERIOD_MISMATCH');
 const row=await comboScheduleRepo.comboSchedule(c,periodId,phase);
 if(!row)throw invalid('Configure the explicit combo phase schedule first.',409,'COMBO_PHASE_SCHEDULE_REQUIRED');
 const bounds=periodBounds(p);if(new Date(row.StartsAt)<bounds.start||new Date(row.EndsAt)>bounds.end)throw invalid('Combo schedule no longer fits its academic period.',409,'COMBO_PHASE_SCHEDULE_STALE');return row;
}

export async function saveComboSchedule(periodId:number,body:unknown,actor:number,existingClient?:PoolClient) {
 const b=inputObject(body,['phase','startsAt','endsAt','reason']),phase=enumValue(b.phase,['INITIAL','CONFIRMATION'],'phase'),start=timestamp(b.startsAt,'startsAt'),end=timestamp(b.endsAt,'endsAt'),reason=requiredText(b.reason,'reason',2000);
 return academicTransaction(async c=>{
 const p=await actualPeriod(c,periodId),bounds=periodBounds(p);
 if((phase==='INITIAL'&&p.Kind!=='SEMESTER')||(phase==='CONFIRMATION'&&p.Kind!=='BLOCK3'))throw invalid('The phase does not match the academic period kind.');
 if(new Date(end)<=new Date(start)||new Date(start)<bounds.start||new Date(end)>bounds.end)throw invalid('Phase dates must fall inside the academic period (Asia/Bangkok); endsAt is exclusive.');
 if(await comboScheduleRepo.excludedComboWindows(c,periodId,phase,start,end))throw invalid('Schedule change excludes an existing window.',409);
 const before=await comboScheduleRepo.comboSchedule(c,periodId,phase);
 const after=await comboScheduleRepo.saveComboSchedule(c,periodId,phase,start,end,reason,actor);
 await audit(c,actor,'AcademicPeriods',periodId,'SET_COMBO_PHASE_SCHEDULE',before,after,reason);return after;
 },existingClient);
}
