import type { PoolClient } from 'pg';
import { readTransaction } from '../../../database/read-transaction';
import { inputError as invalid } from '../../../shared/errors';
import { pagination } from '../../../shared/validation/pagination';
import { enumValue,positiveId,requiredText } from '../../../shared/validation/primitives';
import { enrichListRows } from '../../list-context/list-context.repository';
import { ojtSemesterExists } from '../publication/publish.repository';
import { countResultRows,findResultRows,transcriptResultPage,type ResultFilters } from './result.repository';
import { resultScoreColumns, resultScore, scoreLabel } from './result-scores';

type Row = Record<string, any>;

export function resultApi(r: Row) {
  return {id:r.EvaluationID,resultId:null,evaluationId:r.EvaluationID,assignmentId:r.AssignmentID,studentId:r.StudentID,
    companyId:r.EnterpriseID,positionId:r.PositionID,programId:r.ProgramID,studentCode:r.StudentCode,fullName:r.FullName,
    enterpriseName:r.EnterpriseName,ojtSemesterId:r.OJTSemesterID,semesterCode:r.SemesterCode,semesterName:r.SemesterName??null,
    academicPeriodCode:r.AcademicPeriodCode??null,academicPeriodName:r.AcademicPeriodName??null,academicYearCode:r.AcademicYearCode??null,status:r.Status,
    publishedToStudent:Boolean(r.PublishedToStudent),publishedAt:r.PublishedAt??null,
    officialScore:r.PublishedToStudent&&r.OverallScore!=null?Number(r.OverallScore):null,completionScore:r.CompletionScore==null?null:Number(r.CompletionScore),
    attitudeScore:r.AttitudeScore==null?null:Number(r.AttitudeScore),skillScore:r.SkillScore==null?null:Number(r.SkillScore),
    comments:r.Comments,templateId:r.TemplateID??null,template:r.EvaluationTemplate??null,scoreDetails:r.ScoreDetails??null,evaluatedAt:r.EvaluatedAt,
    overallScore:r.OverallScore==null?null:Number(r.OverallScore),
    evaluatedBy:r.EvaluatedBy,source:r.PublishedToStudent?'QHDN_PUBLICATION':'ENTERPRISE_EVALUATION',outcome:['PASSED','FAILED'].includes(r.Outcome)?r.Outcome:null};
}

export async function list(params:Row,semesterId?:number,exportAll=false,studentUserId?:number,existingClient?:PoolClient,academicView=false) {
  const p=pagination(params,['source','status','outcome','ojtSemesterId','studentId','search','resultId','includeUntransferred',...(exportAll?['format']:[])]);
  const transcript=params.source===undefined?false:enumValue(params.source,['ACADEMIC_HISTORY'],'source')==='ACADEMIC_HISTORY';
  // Accept the previous query flag for older clients; all QHDN reads now include submitted scores.
  if(params.includeUntransferred!==undefined)enumValue(params.includeUntransferred,['true','false'],'includeUntransferred');
  const filter: ResultFilters = { publishedOnly: studentUserId !== undefined || academicView,
    useCurriculumOutcome: !transcript && !academicView && studentUserId === undefined && !exportAll };
  if(params.outcome!==undefined)filter.outcome=enumValue(params.outcome,['PASSED','FAILED'],'outcome');
  if(params.status!==undefined){
    const status=enumValue(params.status,academicView?['CONFIRMED','PENDING_ACADEMIC_CONFIRMATION','REVISION_REQUESTED','PUBLISHED','SUBMITTED']:['SUBMITTED','PUBLISHED'],'status');
    if(academicView&&['PENDING_ACADEMIC_CONFIRMATION','REVISION_REQUESTED'].includes(status))filter.noMatches=true;
    else filter.status=status==='CONFIRMED'?'PUBLISHED':status;
  }
  if(params.resultId!==undefined)filter.resultId=positiveId(params.resultId,'resultId');
  if(params.studentId!==undefined)filter.studentId=positiveId(params.studentId,'studentId');
  if(studentUserId!==undefined)filter.studentUserId=studentUserId;
  if(params.ojtSemesterId!==undefined){const term=positiveId(params.ojtSemesterId,'ojtSemesterId');if(semesterId&&semesterId!==term)throw invalid('Conflicting OJT semester.');semesterId=term;}
  if(semesterId)filter.semesterId=semesterId;
  if(params.search!==undefined)filter.search=requiredText(params.search,'search',100);
  if(p.offset>2147483647)throw invalid('Pagination exceeds allowed range.');
  if(exportAll&&(params.page!==undefined||params.limit!==undefined))throw invalid('Export does not support pagination.');
  return readTransaction(async c=>{
    if(semesterId&&!(await ojtSemesterExists(c,semesterId)))throw invalid('OJT semester not found.',404);
    if(transcript){
      const {total,rows}=await transcriptResultPage(c,filter,exportAll,p.limit,p.offset);
      if(exportAll&&total>10000)throw invalid('Narrow exports to at most 10000 results.',422);
      const items=rows.map(row=>({
        ...resultApi({...row,EvaluationID:row.ResultID,EnterpriseName:'—',OverallScore:row.Score,Outcome:row.Status}),
        resultId:row.ResultID,evaluationId:null,source:'ACADEMIC_HISTORY',status:row.Status,
        officialScore:row.Score==null?null:Number(row.Score),
        semesterCode:row.AcademicPeriodCode,attemptNumber:row.AttemptNumber,grade:row.Grade,
        recordedAt:row.UpdatedAt??row.CreatedAt,confirmedAt:null,
      }));
      return {items:await enrichListRows(c,items),total,...(exportAll?{ojtSemesterId:semesterId}:{page:p.page,limit:p.limit})};
    }
    const total=await countResultRows(c,filter);
    if(exportAll&&total>10000)throw invalid('Narrow exports to at most 10000 results.',422);
    const rows=await findResultRows(c,filter,exportAll,p.limit,p.offset);
    const items=rows.map(row=>{
      const result=resultApi(row);
      // Preserve the existing read contract of the Education screen without requiring its confirmation action.
      if (academicView) return {...result,status:'CONFIRMED',confirmedAt:result.publishedAt,confirmedBy:null};
      if (studentUserId !== undefined || exportAll) return result;
      return {...result,ojtPassScore:row.OjtPassScore??null,outcome:row.CurriculumOutcome??null,
        failureReasons:row.CurriculumOutcome==='FAILED'?row.FailureReasons:[]};
    });
    return {items:await enrichListRows(c,items),total,...(exportAll?{ojtSemesterId:semesterId}:{page:p.page,limit:p.limit})};
  },existingClient);
}

export function resultCsv(items:ReturnType<typeof resultApi>[],_includeEnterpriseScore=true) {
  const cell=(v:unknown)=>{let s=v==null?'':String(v);if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
  const statusLabel=(status:unknown)=>status==='SUBMITTED'?'Chờ công bố':status==='PUBLISHED'?'Đã công bố':status;
  const columns=[
    ['Sinh viên',(r:ReturnType<typeof resultApi>)=>r.fullName],
    ['Mã sinh viên',(r:ReturnType<typeof resultApi>)=>r.studentCode],
    ['Doanh nghiệp',(r:ReturnType<typeof resultApi>)=>r.enterpriseName],
    ...resultScoreColumns(items).map(field=>[scoreLabel(field),(r:ReturnType<typeof resultApi>)=>resultScore(r,field.id)] as const),
    ['Điểm tổng',(r:ReturnType<typeof resultApi>)=>r.overallScore],
    ['Nhận xét',(r:ReturnType<typeof resultApi>)=>r.comments],
    ['Trạng thái',(r:ReturnType<typeof resultApi>)=>statusLabel(r.status)],
  ] as const;
  return '\uFEFF'+[
    columns.map(([label])=>cell(label)).join(','),
    ...items.map(item=>columns.map(([,value])=>cell(value(item))).join(',')),
  ].join('\r\n')+'\r\n';
}
