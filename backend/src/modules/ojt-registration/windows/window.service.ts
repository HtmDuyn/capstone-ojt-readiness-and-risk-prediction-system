import type { PoolClient } from 'pg';
import { wakeEmailAfterCommit } from '../../../shared/email-wakeup';
import { inputError as invalid } from '../../../shared/errors';
import { noticeFingerprint } from '../../../shared/notification.service';
import { pagination } from '../../../shared/validation/pagination';
import { enumValue,inputObject,optionalText,positiveId,requiredText } from '../../../shared/validation/primitives';
import { academicTransaction } from '../../academic/academic-transaction.service';
import { ensureNextOjtSemester } from '../../academic/calendar/ojt-semester-link';
import { actualPeriod,registrationPeriod } from '../../academic/calendar/pathway.service';
import { ids,timestamp } from '../../combo-registration/combo.validation';
import { enrichListRows } from '../../list-context/list-context.repository';
import { notifyRegistrationSchedule } from '../../recruitment/notifications/notification.service';
import { audit } from '../../system/audit.repository';
import { countScopeIds,countWindows,databaseNow,findOjtSemester,findWindowForUpdate,findWindows,handoffRosterExists,saveWindowRecord,setOfficialSemester,setWindowStatus } from './window.repository';
import type { Row } from './window.types';

export function registrationScope(value:unknown) {
 const b=inputObject(value,['programIds','cohortIds','majorIds','studentIds','groupCodes']);const scope:Row={};
 for(const key of ['programIds','cohortIds','majorIds','studentIds'])if(b[key]!==undefined){scope[key]=ids(b[key],key,1000);if(!scope[key].length)throw invalid(`${key} must be nonempty.`);}
 if(b.groupCodes!==undefined){if(!Array.isArray(b.groupCodes)||!b.groupCodes.length||b.groupCodes.length>4)throw invalid('groupCodes must be nonempty.');scope.groupCodes=b.groupCodes.map(v=>enumValue(v,['A','B','C','D'],'groupCodes')).sort();if(new Set(scope.groupCodes).size!==scope.groupCodes.length)throw invalid('Duplicate groupCodes.');}
 if(!scope.programIds&&!scope.cohortIds&&!scope.majorIds&&!scope.studentIds)throw invalid('Specify at least one program, cohort, major or student scope.');return scope;
}

export async function validateScope(c:PoolClient,scope:Row) {for(const key of ['programIds','cohortIds','majorIds','studentIds'] as const)if(scope[key]){const n=await countScopeIds(c,key,scope[key]);if(n!==scope[key].length)throw invalid(`Scope contains unknown ${key}.`,404,'REGISTRATION_SCOPE_NOT_FOUND');}}

export async function semester(c:PoolClient,id:number) {const row=await findOjtSemester(c,id);if(!row)throw invalid('OJT semester not found.',404,'OJT_SEMESTER_NOT_FOUND');return row;}

export async function windowRecord(c:PoolClient,id:number) {const row=await findWindowForUpdate(c,id);if(!row)throw invalid('Registration window not found.',404,'REGISTRATION_WINDOW_NOT_FOUND');return row;}

export const windowApi=(r:Row)=>({id:r.WindowID,recruitmentRoundId:r.RecruitmentRoundID??null,period:r.period??null,semester:r.semester??null,ojtSemesterId:r.OJTSemesterID,academicPeriodId:r.AcademicPeriodID,officialOjtSemesterId:r.TargetSemesterID??null,officialSemesterName:r.TargetSemesterName??null,requiredRelativeSemester:r.RequiredRelativeSemester,name:r.Name,scope:r.Scope,startsAt:r.StartsAt,endsAt:r.EndsAt,status:r.Status,createdBy:r.CreatedBy,createdAt:r.CreatedAt,updatedAt:r.UpdatedAt,openedBy:r.OpenedBy,openedAt:r.OpenedAt,closedBy:r.ClosedBy,closedAt:r.ClosedAt});

export async function listWindows(params:Row) {const p=pagination(params,['ojtSemesterId','status']);const sid=params.ojtSemesterId===undefined?null:positiveId(params.ojtSemesterId,'ojtSemesterId'),status=params.status===undefined?null:enumValue(params.status,['DRAFT','OPEN','CLOSED'],'status');return academicTransaction(async c=>{const total=await countWindows(c,sid,status);const items=(await findWindows(c,sid,status,p.limit,p.offset)).map(windowApi);return {items:await enrichListRows(c,items),total,page:p.page,limit:p.limit};});}

async function saveWindowFields(body:unknown,actor:number,id:number|undefined,client:PoolClient) {
 const b=inputObject(body,['name','ojtSemesterId','academicPeriodId','requiredRelativeSemester','scope','startsAt','endsAt','reason']);const c=client;
 const before=id?await windowRecord(c,id):null;const w:Row={...before};
 if(before&&before.Status!=='DRAFT'&&Object.keys(b).some(k=>!['name','endsAt','reason'].includes(k)))throw invalid('After opening, only name and deadline can change. Scope, semester and start time are fixed.',409,'REGISTRATION_WINDOW_SCOPE_LOCKED');
 if(before&&before.Status!=='DRAFT')requiredText(b.reason,'reason',2000);
 for(const [key,col] of [['name','Name'],['ojtSemesterId','OJTSemesterID'],['scope','Scope'],['startsAt','StartsAt'],['endsAt','EndsAt']])if(!id||key in b)w[col]=key==='name'?requiredText(b[key],key,150):key==='scope'?registrationScope(b[key]):key.endsWith('At')?timestamp(b[key],key):positiveId(b[key],key);
 if(!id&&b.reason!==undefined)requiredText(b.reason,'reason',2000);if(id&&Object.keys(b).every(k=>k==='reason'))throw invalid('Provide an editable field.');
 const term=await semester(c,w.OJTSemesterID);
 w.AcademicPeriodID=positiveId(b.academicPeriodId??before?.AcademicPeriodID??term.AcademicPeriodID,'academicPeriodId');
 if(w.AcademicPeriodID!==term.AcademicPeriodID)throw invalid('academicPeriodId must match the selected OJT semester.',409,'REGISTRATION_PERIOD_MISMATCH');
 w.RequiredRelativeSemester=positiveId(b.requiredRelativeSemester??6,'requiredRelativeSemester');
 if(w.RequiredRelativeSemester!==6)throw invalid('Registration windows use relative curriculum semester 6 as the minimum OJT pathway.',409,'OJT_MINIMUM_SEMESTER_REQUIRED');
 if(!before) {
  const period=await actualPeriod(c,w.AcademicPeriodID);
  if(period.Kind!=='SEMESTER'||period.CalendarStatus!=='ACTIVE')throw invalid('Chỉ tạo đợt đăng ký OJT trong học kỳ đang diễn ra.',409,'REGISTRATION_PERIOD_NOT_ACTIVE');
 }
 if(new Date(w.EndsAt)<=new Date(w.StartsAt))throw invalid('endsAt must be after startsAt.');await semester(c,w.OJTSemesterID);await validateScope(c,w.Scope);
 if(w.Status==='OPEN'&&new Date(w.EndsAt)<=await databaseNow(c))throw invalid('An open window deadline must be in the future.',409);
 const saved=await saveWindowRecord(c,w,actor,id);
 if(!saved.RecruitmentRoundID&&(!before||before.AcademicPeriodID!==saved.AcademicPeriodID))
  await setOfficialSemester(c,saved.WindowID,await ensureNextOjtSemester(c,saved.AcademicPeriodID));
 const after=await windowRecord(c,saved.WindowID);
 await audit(c,actor,'OJTRegistrationWindows',after.WindowID,id?'UPDATE':'CREATE',before,after,optionalText(b.reason,'reason',2000)??undefined);
 return windowApi(after);

}

async function changeWindow(id:number,action:'open'|'close',body:unknown,actor:number,client:PoolClient) {
 const b=inputObject(body,['reason']),reason=requiredText(b.reason,'reason',2000),c=client;
 const before=await windowRecord(c,id),status=action==='open'?'OPEN':'CLOSED';
 let officialSemesterId=before.TargetSemesterID??null;
 if(action==='open'){
 const period=await registrationPeriod(c,before);
 if(period.CalendarStatus!=='ACTIVE')throw invalid('Chỉ mở đợt đăng ký OJT trong học kỳ đang diễn ra.',409,'REGISTRATION_PERIOD_NOT_ACTIVE');
 if(!before.RecruitmentRoundID&&!officialSemesterId){
  officialSemesterId=await ensureNextOjtSemester(c,before.AcademicPeriodID);
  await setOfficialSemester(c,id,officialSemesterId);
 }
 }
 if(before.Status===status)return {...windowApi(before),replayed:true};
 if(action==='close'&&before.Status!=='OPEN')throw invalid('Only an open window can be closed.',409,'REGISTRATION_WINDOW_NOT_OPEN');
 if(action==='open'){
 if(!(await handoffRosterExists(c,before.OJTSemesterID,before.Scope,officialSemesterId)))throw invalid('Không có sinh viên đủ điều kiện trong phạm vi đợt.',409,'HANDOFF_ROSTER_EMPTY');
 await validateScope(c,before.Scope);if(new Date(before.EndsAt)<=await databaseNow(c))throw invalid('Extend the deadline before opening an expired window.',409,'REGISTRATION_WINDOW_EXPIRED');}
 const after=await setWindowStatus(c,id,action,actor);await audit(c,actor,'OJTRegistrationWindows',id,action==='open'?'OPEN':'CLOSE',before,after,reason);return {...windowApi(await windowRecord(c,after.WindowID)),replayed:false};}

export async function saveWindow(body:unknown,actor:number,id?:number) {
 const b=inputObject(body,["name","ojtSemesterId","academicPeriodId","requiredRelativeSemester","scope","startsAt","endsAt","reason"].concat(id?['status']:[]));
 const {status,...fields}=b;
 const hasFields=Object.keys(fields).some(key=>key!=='reason');
 if(id&&!hasFields&&status===undefined)throw invalid('Provide a field or status to update.');
 const target=status===undefined?undefined:enumValue(status,['OPEN','CLOSED'],'status');
 return academicTransaction(async client=>{
  const before=id?await windowRecord(client,id):undefined;
  let result;
  if(!id||hasFields)result=await saveWindowFields(fields,actor,id,client);
  if(target!==undefined)result=await changeWindow(id!,target==='OPEN'?'open':'close',{reason:b.reason},actor,client);
  const after=await windowRecord(client,id??result!.id);
  if(!before||noticeFingerprint(before)!==noticeFingerprint(after))await notifyRegistrationSchedule(client,after,
    after.Status==='CLOSED'?'Đóng đăng ký OJT: ':'Lịch đăng ký OJT: ','SCHEDULE',
    after.Status==='CLOSED'?new Date(Date.now()+86400000):new Date(after.EndsAt));
  return result;
 }).then(wakeEmailAfterCommit);
}
