import type { PoolClient } from 'pg';
import type { Actor } from '../../../shared/actor.types';
import { inputError as academicError } from '../../../shared/errors';
import { inputObject,positiveId } from '../../../shared/validation/primitives';
import { enrichListRows } from '../../list-context/list-context.repository';
import { schedule } from '../../student-portal/advisory/advisory.service';
import { academicTransaction } from '../academic-transaction.service';
import { saveComboSchedule } from '../combo-schedule/combo-schedule.service';
import { findRecord } from '../resources/academic-read.service';
import { resources } from '../resources/academic.repository';
import { saveResource } from '../resources/academic.service';
import { findOjtPeriodSchedule,findPeriodPhases } from './calendar.repository';

export async function periodConfiguration(c:PoolClient,id:number){
  const schedules=(await findPeriodPhases(c, [id])).rows;
  const advisory=(await findOjtPeriodSchedule(c, [id])).rows;
  return {comboPhaseSchedules:await enrichListRows(c,schedules),advisorySchedule:(await enrichListRows(c,advisory))[0]??null};
}

export async function savePeriodResource(body:unknown,actor:Actor,id?:number){
  const input=inputObject(body,[...Object.keys(resources['academic-periods'].fields),'ojt','comboPhaseSchedules','advisorySchedule']);
  const {comboPhaseSchedules,advisorySchedule,...metadata}=input;
  if(comboPhaseSchedules!==undefined&&(!Array.isArray(comboPhaseSchedules)||!comboPhaseSchedules.length||comboPhaseSchedules.length>2))throw academicError('comboPhaseSchedules must contain 1–2 schedules.');
  if(Array.isArray(comboPhaseSchedules)&&new Set(comboPhaseSchedules.map(s=>(s as any)?.phase)).size!==comboPhaseSchedules.length)throw academicError('Duplicate combo phases.');
  return academicTransaction(async c=>{
    const period=Object.keys(metadata).length||id===undefined?await saveResource('academic-periods',metadata,actor.userId,id,c):await findRecord(c,'academic-periods',positiveId(id));
    if(Array.isArray(comboPhaseSchedules))for(const entry of comboPhaseSchedules)await saveComboSchedule(period.id,entry,actor.userId,c);
    if(advisorySchedule!==undefined)await schedule(period.id,actor,advisorySchedule,c);
    return {...(await enrichListRows(c,[period]))[0],...await periodConfiguration(c,period.id)};
  });
}
