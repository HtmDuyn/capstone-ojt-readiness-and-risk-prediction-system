import type { PoolClient } from 'pg';
import { invalid } from '../students/student.validation';
import * as sharedRepo from './shared.repository';
export type Row = Record<string, any>;
export type Actor = { userId:number; roleCode:string; studentId?:number|null };
const requestProfiles = new WeakMap<Actor, Row>();
export async function ownStudent(c:PoolClient, actor:Actor) {
  if(actor.roleCode!=='STUDENT')throw invalid('Student access required.',403,'FORBIDDEN');
  const cached = requestProfiles.get(actor);
  if(cached) return cached;
  const s=await sharedRepo.studentForActor(c,actor.studentId,actor.userId);
  if(!s)throw invalid('Student profile not found.',404,'STUDENT_NOT_FOUND');
  if(s.Status!=='ACTIVE'||s.AccountStatus!=='ACTIVE')throw invalid('Student profile is inactive.',403,'STUDENT_INACTIVE');requestProfiles.set(actor,s);return s;
}
export function inScope(scope:Row,s:Row) {
  return Object.entries({programIds:s.ProgramID,cohortIds:s.CohortID,groupCodes:s.GroupCode,majorIds:s.SpecializationID,studentIds:s.StudentID}).every(([key,v])=>!scope[key]||scope[key].includes(v));
}
export function publicEligibility(value:Row|null) {
  if(!value)return null;
  const {checkedBy,confirmation,rule,...data}=value;void checkedBy;
  return {...data,rule:rule?{id:rule.id,version:rule.version,minCredits:rule.minCredits,maxUnpassedCourses:rule.maxUnpassedCourses,debtBasis:rule.debtBasis}:null,...(confirmation?{confirmation:{confirmedAt:confirmation.confirmedAt}}:{})};
}
