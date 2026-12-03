import { assignPlacementWithClient } from '../academic/academic.service';
import type { PoolClient } from 'pg';
import { academicTransaction } from '../academic/academic-transaction.service';
import { audit } from '../system/audit.repository';
import { invalid, pagination, positiveId, inputObject, requiredText, optionalText, enumValue, resultValues, batchId } from './student.validation';

import * as studentRepo from './student.repository';
export { studentSelect, resultSelect } from './student.repository';
export async function student(id: number) {
  const row = await studentRepo.studentById(id);
  if (!row) throw invalid('Student not found.',404,'STUDENT_NOT_FOUND');
  return row;
}
export async function listStudents(params: Record<string,unknown>, exporting=false):Promise<{total:number;items:Record<string,any>[];page:number;limit:number}> {
 const p=pagination(params,['search','status','programId','majorId','cohortId','groupCode','enrollmentYear','currentSemester','importedOnly','importBatchId']);
 const filters:studentRepo.StudentFilters={importedOnly:params.importedOnly===undefined?false:enumValue(params.importedOnly,['true','false'],'importedOnly')==='true'};
 if(params.importBatchId!==undefined)filters.importBatchId=batchId(params.importBatchId);
 if(params.search!==undefined)filters.search=requiredText(params.search,'search',100);
 if(params.status!==undefined)filters.status=requiredText(params.status,'status',30);
 if(params.groupCode!==undefined)filters.groupCode=enumValue(params.groupCode,['A','B','C','D'],'groupCode');
 if(params.currentSemester!==undefined){const value=params.currentSemester;if((typeof value!=='number'&&typeof value!=='string')||!/^[0-9]$/.test(String(value)))throw invalid('currentSemester must be an integer between 0 and 9.');filters.currentSemester=Number(value);}
 for(const key of ['programId','majorId','cohortId','enrollmentYear'] as const)if(params[key]!==undefined)filters[key]=positiveId(params[key],key);
 const row=await studentRepo.studentPage(filters,exporting?10001:p.limit,exporting?0:p.offset);
 if(exporting&&row.total>10000)throw invalid('Narrow export to at most 10000 students.',422,'EXPORT_TOO_LARGE');
 return {total:row.total,items:await studentRepo.enrichStudentListRows(row.items),page:p.page,limit:p.limit};
}

// Compact projection for the education progress table.
export async function listStudentProgress(params: Record<string,unknown>) {
 const p=pagination(params,[]),row=await studentRepo.studentProgressPage(p.limit,p.offset);
 const items=row.items.map((item:Record<string,any>)=>{const {programTotalCredits,curriculumCode,...summary}=item;return {...summary,program:curriculumCode===null?null:{code:curriculumCode,totalCredits:programTotalCredits}};});
 return {total:row.total,items,page:p.page,limit:p.limit};
}

export async function patchStudent(id: number, body: unknown, actorId: number) {
  const input=inputObject(body,['fullName','phone','status','programId','placement','reason']);
  const reason=requiredText(input.reason,'reason',2000);
  const fields: Record<string,unknown>={};
  if ('status' in input) fields.Status=enumValue(input.status,['ACTIVE','INACTIVE','SUSPENDED','GRADUATED','DROPPED_OUT'],'status');
  if ('programId' in input) fields.ProgramID=input.programId===null ? null : positiveId(input.programId,'programId');
  const userFields: Record<string,unknown>={};
  if ('fullName' in input) userFields.FullName=requiredText(input.fullName,'fullName',100);
  if ('phone' in input) userFields.Phone=optionalText(input.phone,'phone',20);
  if (!Object.keys(fields).length && !Object.keys(userFields).length && input.placement===undefined) throw invalid('Provide at least one profile field.');
  return academicTransaction(async client => {
    const before=await studentRepo.lockedStudent(client,id);
    if (!before) throw invalid('Student not found.',404,'STUDENT_NOT_FOUND');
    const beforeUser=await studentRepo.lockedUserContact(client,before.UserID);
    await studentRepo.updateProfileFields(client,id,before.UserID,fields,userFields);
    if(input.placement!==undefined) {
      const placement=inputObject(input.placement,['cohortId','groupCode','entryAcademicPeriodId','currentAcademicPeriodId']);
      if(!Object.keys(placement).length)throw invalid('Provide at least one placement field.');
      await assignPlacementWithClient(client,id,{...placement,reason},actorId);
    }
    await audit(client,actorId,'Students',id,'UPDATE_PROFILE',{...before,...beforeUser},{...before,...beforeUser,...fields,...userFields},reason);
    return studentRepo.studentById(id,false,client);
  });
}
export async function resultPeriod(client: PoolClient, studentId: number, periodId: number) {
  const period=await studentRepo.academicPeriod(client,periodId);
  if (!period) throw invalid('Academic period not found.');
  const stage=await studentRepo.curriculumStage(client,studentId,periodId);
  if(stage===null||stage===undefined)throw invalid('Map the cohort curriculum stage to this calendar semester before importing results.');
  return {academicYearId:period.AcademicYearID,semesterTaken:stage};
}
export async function patchResult(id: number, body: unknown, actorId: number) {
  const input=inputObject(body,['courseId','academicPeriodId','attemptNumber','score','grade','gradePoints','status','sourceReference','reason']);
  const reason=requiredText(input.reason,'reason',2000);
  if (Object.keys(input).length===1) throw invalid('Provide at least one result field.');
  return academicTransaction(async client => {
    const old=await studentRepo.lockedCourseResult(client,id);
    if (!old) throw invalid('Course result not found.',404,'RESULT_NOT_FOUND');
    if(old.OJTResultID)throw invalid('A synchronized official OJT grade is immutable.',409,'OFFICIAL_OJT_GRADE_IMMUTABLE');
    const values=resultValues({status:old.Status,score:old.Score===null?null:Number(old.Score),grade:old.Grade,gradePoints:old.GradePoints===null?null:Number(old.GradePoints),sourceReference:old.SourceReference,...input});
    const courseId=positiveId(input.courseId??old.CourseID,'courseId');
    const periodId=positiveId(input.academicPeriodId??old.AcademicPeriodID,'academicPeriodId');
    const attempt=positiveId(input.attemptNumber??old.AttemptNumber,'attemptNumber');
    if (attempt>100) throw invalid('attemptNumber must not exceed 100.');
    const period=await resultPeriod(client,old.StudentID,periodId);
    const after=await studentRepo.updateCourseResult(client,[id,courseId,periodId,attempt,values.score,values.grade,values.gradePoints,values.status,values.sourceReference,period.academicYearId,period.semesterTaken,actorId]);
    await audit(client,actorId,'StudentCourseResults',id,'CORRECT_RESULT',old,after,reason);
    return studentRepo.courseResultById(client,id);
  });
}
