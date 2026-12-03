import type { PoolClient } from 'pg';
import { readTransaction } from '../../../database/read-transaction';
import type { Actor } from "../../../shared/actor.types";
import { inputError as invalid } from '../../../shared/errors';
import { pagination } from '../../../shared/validation/pagination';
import { enumValue,positiveId } from '../../../shared/validation/primitives';
import { enrichListRows } from '../../list-context/list-context.repository';
import { staff } from '../../ojt-catalog/staff.policy';
import type { Row } from "../../ojt-registration/windows/window.types";
import type { ReportType } from './report.repository';
import { findDashboardSummary,findReportCompany,findReportPage,findReportSemester } from './report.repository';
export type { ReportType } from './report.repository';

export type Filters={ojtSemesterId:number|null;companyId:number|null};

const reportTypes:ReportType[]=['acceptance','internships','enterprise-feedback'];

export function reportQuery(params:Row,kind:'report'|'export'){
  const allowed=['ojtSemesterId','companyId',...(kind==='export'?['type','format']:['type'])];
  const p=pagination(params,allowed);
  if(kind==='export'&&(params.page!==undefined||params.limit!==undefined))throw invalid('Export does not support pagination.');
  if(p.offset>2147483647)throw invalid('Pagination exceeds allowed range.');
  const filters:Filters={ojtSemesterId:params.ojtSemesterId===undefined?null:positiveId(params.ojtSemesterId,'ojtSemesterId'),companyId:params.companyId===undefined?null:positiveId(params.companyId,'companyId')};
  const type=enumValue(params.type,reportTypes,'type') as ReportType;
  const format=kind==='export'?enumValue(params.format??'csv',['csv','json'],'format'):undefined;
  return {filters,...p,type,format};
}

async function validateScope(c:PoolClient,f:Filters){
  if(f.ojtSemesterId!==null&&!(await findReportSemester(c, [f.ojtSemesterId])).rowCount)throw invalid('OJT semester not found.',404,'OJT_SEMESTER_NOT_FOUND');
  if(f.companyId!==null&&!(await findReportCompany(c, [f.companyId])).rowCount)throw invalid('Company not found.',404,'COMPANY_NOT_FOUND');
}

export async function report(type:ReportType,params:Row,actor:Actor,exportAll=false){
 staff(actor);
 const q=reportQuery(params,exportAll?'export':'report');
 return readTransaction(async c=>{
  await validateScope(c,q.filters);
  const args=[q.filters.ojtSemesterId,q.filters.companyId];
  // Materialize aggregation once for both the total and page; cap export payloads.
  const pageArgs=exportAll?[...args,10000,0]:[...args,q.limit,q.offset];
  const {total,items:rows}=(await findReportPage(c, type, pageArgs)).rows[0];
  if(exportAll&&total>10000)throw invalid('Export exceeds 10000 rows. Narrow the filters.',422,'QHDN_EXPORT_TOO_LARGE');
  if(type==='enterprise-feedback')for(const row of rows)if(row.lastEvaluatedAt!==null)row.lastEvaluatedAt=new Date(row.lastEvaluatedAt).toISOString();
  return {type,filters:q.filters,items:await enrichListRows(c,rows),total,...(exportAll?{}:{page:q.page,limit:q.limit})};
 });
}

export async function dashboardSummary(semesterId:number,actor:Actor) {
  staff(actor);
  return readTransaction(async c=>{
    const {rows:[summary]}=await findDashboardSummary(c, [semesterId,null]);
    if(!summary)throw invalid('OJT semester not found.',404,'OJT_SEMESTER_NOT_FOUND');
    return summary;
  });
}

export const reportColumns:Record<ReportType,string[]>={
 acceptance:['ojtSemesterId','semesterCode','companyId','companyName','currentStudents','pending','accepted','rejected','acceptanceRate','coordinationAttempts','pendingAttempts','acceptedAttempts','rejectedAttempts'],
 internships:['ojtSemesterId','semesterCode','companyId','companyName','totalAssignments','assigned','active','completed','failed','cancelled','assignedStudents','totalResults','publishedResults','unpublishedResults','averageOverallScore'],
 'enterprise-feedback':['ojtSemesterId','semesterCode','companyId','companyName','eligibleAssignments','evaluationCount','missingEvaluations','evaluationCoverageRate','averageCompletionScore','averageAttitudeScore','averageSkillScore','averageOverallScore','commentsCount','enterpriseSubmittedCount','staffEnteredCount','lastEvaluatedAt']
};

export function reportCsv(type:ReportType,items:Row[]){
 const cell=(value:unknown)=>{let s=value==null?'':value instanceof Date?value.toISOString():String(value);if(/^\s*[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
 const cols=reportColumns[type];return '\uFEFF'+[cols.map(cell).join(','),...items.map(row=>cols.map(col=>cell(row[col])).join(','))].join('\r\n');
}
