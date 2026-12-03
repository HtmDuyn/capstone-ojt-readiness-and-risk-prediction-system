import { readTransaction } from '../../../database/read-transaction';
import { inputError as invalid } from '../../../shared/errors';
import { pagination } from '../../../shared/validation/pagination';
import { enumValue,positiveId } from '../../../shared/validation/primitives';
import { enrichListRows } from '../../list-context/list-context.repository';
import { demandRows } from './report-format';
import { courseExistsForReport } from './report-read.repository';
import { readReports } from './report-scope.service';
import { scopeKeys,type Row } from './report.service';
export { csvReport } from './report-format';

const publicStudent=(r:Row)=>({studentId:r.studentId,studentCode:r.studentCode,fullName:r.fullName,programId:r.programId,cohortId:r.cohortId,groupCode:r.groupCode,majorId:r.majorId,comboIds:r.comboIds,category:r.category,officialCheckId:r.officialCheckId,officialStale:r.officialStale,evaluation:r.evaluation,missingRequiredCourses:r.missingRequiredCourses,alternativeRequirements:r.alternativeRequirements,dataIssues:r.dataIssues,alertTypes:r.alertTypes});

const deadlineStatus=(deadline:unknown,now:string)=>deadline==null?'NOT_CONFIGURED':new Date(String(deadline))>new Date(now)?'UPCOMING':'OVERDUE';

export async function alerts(params:Row) {
  const p=pagination(params,[...scopeKeys,'type']);
  const type=params.type===undefined?null:enumValue(params.type,['CREDIT_SHORTFALL','MISSING_REQUIRED_COURSES','EXCESS_FAILED_COURSES'],'type');
  return readTransaction(async c=>{
    const {requested,scopes,data}=await readReports(c,params,['type'],false),computedAt=new Date().toISOString();
    const all=data.flatMap(d=>d.rows.filter((r:Row)=>r.alertTypes.length&&(!type||r.alertTypes.includes(type))).map((r:Row)=>({...publicStudent(r),
      ojtSemesterId:d.scope.ojtSemesterId,academicPeriodId:d.scope.academicPeriodId,
      assessmentDeadline:d.scope.assessmentDeadline,deadlineStatus:deadlineStatus(d.scope.assessmentDeadline,computedAt)})));
    return {scope:requested,scopes,total:all.length,page:p.page,limit:p.limit,items:await enrichListRows(c,all.slice(p.offset,p.offset+p.limit)),
      deadlineStatus:scopes.length===1?deadlineStatus(scopes[0].assessmentDeadline,computedAt):scopes.length?'PER_SEMESTER':'NOT_CONFIGURED',
      studentsWithDataIssues:data.reduce((n,d)=>n+d.rows.filter((r:Row)=>r.dataIssues.length).length,0),computedAt};
  });
}

export async function courseDemand(params:Row,exporting=false) {
  const p=pagination(params,[...scopeKeys,'includeInProgress','excludeNonOjtCreditCourses','courseId','format']);
  const courseId=params.courseId===undefined?null:positiveId(params.courseId,'courseId');
  if(params.includeInProgress!==undefined&&!['true','false'].includes(params.includeInProgress))throw invalid('includeInProgress must be true or false.');
  if(params.excludeNonOjtCreditCourses!==undefined&&!['true','false'].includes(params.excludeNonOjtCreditCourses))throw invalid('excludeNonOjtCreditCourses must be true or false.');
  const withProgress=params.includeInProgress==='true';
  const excludeNonOjtCreditCourses=params.excludeNonOjtCreditCourses==='true';
  if(!exporting&&params.format!==undefined)throw invalid('format is only supported for export.');
  return readTransaction(async c=>{
    const {requested,scopes,data}=await readReports(c,params,['includeInProgress','excludeNonOjtCreditCourses','courseId','format'],false);
    if(courseId&&!(await courseExistsForReport(c, [courseId])).rowCount)throw invalid('Course not found.',404);
    const details=data.flatMap(d=>d.period?demandRows(d,withProgress):[])
      .filter(r=>(!courseId||r.courseId===courseId)&&(!excludeNonOjtCreditCourses||r.excludedFromOjtCredits!==true));
    const byCourse=new Map<string,Row>();
    for(const r of details){
      const key=`${r.ojtSemesterId}:${r.academicPeriodId}:${r.courseId}`;
      let group=byCourse.get(key);
      if(!group){group={courseId:r.courseId,courseCode:r.courseCode,courseName:r.courseName,ojtSemesterId:r.ojtSemesterId,academicPeriodId:r.academicPeriodId,periodCode:r.periodCode,periodKind:r.periodKind,students:new Map()};byCourse.set(key,group);}
      group.students.set(r.studentId,r);
    }
    const groups=[...byCourse.values()].sort((a,b)=>a.courseCode.localeCompare(b.courseCode)||a.ojtSemesterId-b.ojtSemesterId).map(g=>{
      const students:Row[]=[...g.students.values()];
      return {...g,students,studentCount:students.length,retakeCount:students.filter(r=>r.reason==='RETAKE').length,inProgressCount:students.filter(r=>r.reason==='IN_PROGRESS').length};
    });
    const metadata={scope:requested,scopes,includeInProgress:withProgress,
      studentsWithDataIssues:await enrichListRows(c,data.flatMap(d=>d.rows.filter((r:Row)=>r.dataIssues.length).map((r:Row)=>({studentId:r.studentId,studentCode:r.studentCode,fullName:r.fullName,ojtSemesterId:d.scope.ojtSemesterId,issues:r.dataIssues})))),
      unresolvedAlternatives:await enrichListRows(c,data.flatMap(d=>d.rows.filter((r:Row)=>r.alternativeRequirements.length).map((r:Row)=>({studentId:r.studentId,studentCode:r.studentCode,fullName:r.fullName,ojtSemesterId:d.scope.ojtSemesterId,requirements:r.alternativeRequirements})))),computedAt:new Date().toISOString()};
    if(exporting){
      const unique=[...new Map(details.map(r=>[`${r.ojtSemesterId}:${r.academicPeriodId}:${r.studentId}:${r.courseId}`,r])).values()];
      if(unique.length>100000)throw invalid('Narrow export scope to at most 100000 student-course rows.',422);
      return {...metadata,total:unique.length,items:await enrichListRows(c,unique)};
    }
    return {...metadata,total:groups.length,page:p.page,limit:p.limit,items:await enrichListRows(c,groups.slice(p.offset,p.offset+p.limit))};
  });
}
