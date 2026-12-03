import type { PoolClient } from 'pg';
import { inputError as invalid } from '../../../shared/errors';
import type { ReportSource,Row } from './report.repository';
import * as reportRepo from './report.repository';

export async function loadReportSource(c:PoolClient,scope:Row,selectedIds?:number[],lockSource=true) {
 const term=(await reportRepo.sourceQuery(c,'term',[scope.ojtSemesterId])).rows[0];if(!term)throw invalid('OJT semester not found.',404);
 for(const key of ['programId','cohortId','majorId','comboId'])if(scope[key]&&!(await reportRepo.reportReferenceExists(c,key,scope[key])))throw invalid(`${key} not found.`,404);
 const periods=(await reportRepo.sourceQuery(c,'periods',[])).rows;
 const period=scope.academicPeriodId?periods.find(p=>p.AcademicPeriodID===scope.academicPeriodId):null;if(scope.academicPeriodId&&!period)throw invalid('Academic period not found.',404);
 const students=(await reportRepo.sourceQuery(c,'students',[scope.programId??null,scope.cohortId??null,scope.majorId??null,scope.groupCode??null,scope.comboId??null,selectedIds??null],lockSource)).rows;
 if(students.length>20000)throw invalid('Narrow the report scope to at most 20000 active students.',422,'REPORT_SCOPE_TOO_LARGE');
 const studentIds=students.map(s=>s.StudentID),programIds=[...new Set(students.map(s=>s.ProgramID).filter(Boolean))];
 const programs=(await reportRepo.sourceQuery(c,'programs',[programIds])).rows;
 const courses=(await reportRepo.sourceQuery(c,'courses',[programIds])).rows;
 const attempts=(await reportRepo.sourceQuery(c,'attempts',[studentIds])).rows;
 const aliases=(await reportRepo.sourceQuery(c,'aliases',[programIds])).rows;
 const policies=(await reportRepo.sourceQuery(c,'policies',[programIds])).rows;
 const placements=(await reportRepo.sourceQuery(c,'placements',[studentIds])).rows;
 const selections=(await reportRepo.sourceQuery(c,'selections',[studentIds])).rows;
 const options=(await reportRepo.sourceQuery(c,'options',[studentIds])).rows;
 const invalidGroups=(await reportRepo.sourceQuery(c,'invalidGroups',[studentIds])).rows;
 const weights=(await reportRepo.sourceQuery(c,'weights',[programIds])).rows;
 const rules=(await reportRepo.sourceQuery(c,'rules',[programIds,scope.ojtSemesterId])).rows;
 const official=(await reportRepo.sourceQuery(c,'official',[studentIds,scope.ojtSemesterId])).rows;
 const catalog=(await reportRepo.sourceQuery(c,'catalog',[])).rows;
 const combos=(await reportRepo.sourceQuery(c,'combos',[programIds])).rows;
 const names=(await reportRepo.sourceQuery(c,'names',[])).rows;
 const majors=(await reportRepo.sourceQuery(c,'majors',[])).rows;
 return {term,periods,period,students,programs,courses,attempts,aliases,policies,placements,selections,options,invalidGroups,weights,rules,official,catalog,combos,names,majors};
}

export async function loadReadReportSources(client:PoolClient,scopes:Row[]):Promise<ReportSource[]> {
 if(!scopes.length)return [];
 const scope=scopes[0],semesterIds=[...new Set(scopes.map(item=>item.ojtSemesterId))];
 const checks=['programId','cohortId','majorId','comboId'];
 const context=await reportRepo.findReadReportContext(client,scopes);
 const terms = context.terms.rows,periods = context.periods.rows,students = context.students.rows;
 const termsById = new Map(terms.map(term => [term.OJTSemesterID,term]));
 if (!termsById.has(scope.ojtSemesterId)) throw invalid('OJT semester not found.',404);
 for (const key of checks) if (scope[key] && !context[key].rowCount) throw invalid(key+' not found.',404);
 if (scope.academicPeriodId && !periods.some(period => period.AcademicPeriodID === scope.academicPeriodId)) throw invalid('Academic period not found.',404);
 if (students.length > 20000) throw invalid('Narrow the report scope to at most 20000 active students.',422,'REPORT_SCOPE_TOO_LARGE');
 const studentIds = students.map(student => student.StudentID),programIds = [...new Set(students.map(student => student.ProgramID).filter(Boolean))];
 const {shared,relations}=await reportRepo.findReadReportRelations(client,studentIds,programIds,semesterIds);
 return scopes.map(item => {
  const term = termsById.get(item.ojtSemesterId);
  if (!term) throw invalid('OJT semester not found.',404);
  const period = item.academicPeriodId ? periods.find(row => row.AcademicPeriodID === item.academicPeriodId) : null;
  if (item.academicPeriodId && !period) throw invalid('Academic period not found.',404);
  return {...shared,term,periods,period,students,
   rules: relations.rules.rows.filter(row => row.__reportScopeSemesterId === 0 || row.__reportScopeSemesterId === item.ojtSemesterId)
    .map(({__reportScopeSemesterId: _scope, ...rule}) => rule),
   official: relations.official.rows.filter(row => row.OJTSemesterID === item.ojtSemesterId),
  } as ReportSource;
 });
}
