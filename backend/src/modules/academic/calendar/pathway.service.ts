import type { PoolClient } from 'pg';
import { inputError as invalid } from '../../../shared/errors';
import type { Row } from '../resources/academic.types';
import * as pathwayRepo from './pathway.repository';

export const dayString=(d:Date|string)=>d instanceof Date?`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`:d;

export const periodBounds=(p:Row)=>({start:new Date(dayString(p.StartDate)+'T00:00:00+07:00'),end:new Date(new Date(dayString(p.EndDate)+'T00:00:00+07:00').getTime()+86400000)});

export async function actualPeriod(c:PoolClient,id:number) {
 const p=await pathwayRepo.actualPeriod(c,id);
 if(!p)throw invalid('Academic period not found.',404);return p;
}

export async function relativeSemester(c:PoolClient,studentId:number,targetId:number) {
 await actualPeriod(c,targetId);
 const stage=await pathwayRepo.relativeSemester(c,studentId,targetId);
 if(stage===null||stage===undefined)throw invalid('Map this cohort curriculum stage (0–9) to the selected calendar semester first.',409,'ACTUAL_PATHWAY_REQUIRED');
 return stage as number;
}

// OJT202 is recommended in semester 6, but students may start OJT later if their pathway is delayed.
export async function assertOjtPathway(c:PoolClient,studentId:number,semesterId:number,requireMinimumSemester=true) {
 const term=await pathwayRepo.ojtSemesterPeriod(c,semesterId);
 if(!term?.AcademicPeriodID)throw invalid('OJT semester must reference an actual academic period.',409,'OJT_PERIOD_REQUIRED');
 const target=await actualPeriod(c,term.AcademicPeriodID);
 if(target.Kind!=='SEMESTER')throw invalid('OJT must use a regular semester.',409,'OJT_PERIOD_REQUIRED');
 const relative=await relativeSemester(c,studentId,target.AcademicPeriodID);
 if(requireMinimumSemester&&relative<6)throw invalid('OJT dapat dimulai mulai semester kurikulum ke-6; mahasiswa dengan jalur tertunda dapat mengikuti OJT pada semester berikutnya.',409,'OJT_MINIMUM_SEMESTER_REQUIRED');
 return {relativeSemester:relative};
}

export async function registrationPeriod(c:PoolClient,w:Row) {
 if(!w.AcademicPeriodID)throw invalid('Configure the OJT target academic period before opening this window.',409,'REGISTRATION_PERIOD_REQUIRED');
 const target=await actualPeriod(c,w.AcademicPeriodID);
 const term=await pathwayRepo.ojtSemester(c,w.OJTSemesterID);
 if(!term)throw invalid('OJT semester not found.',404);
 if(target.Kind!=='SEMESTER'||term.AcademicPeriodID!==target.AcademicPeriodID||w.RequiredRelativeSemester!==6)throw invalid('The window must match its selected calendar period; relative curriculum semester 6 is the minimum OJT pathway.',409,'REGISTRATION_PERIOD_MISMATCH');
 return target;
}
