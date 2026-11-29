import { enrichListRows } from '../../shared/list-context';
import { officialEvaluationRelation } from '../ojt-results/official-evaluation';
import type { PoolClient } from 'pg';
import { readTransaction } from './read.repository';
import { invalid, positiveId, enumValue, pagination } from '../students/student.validation';
import type { Actor, Row } from '../ojt-registration/window.service';
import { staff } from './catalog.service';

export type ReportType='acceptance'|'internships'|'enterprise-feedback';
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
  if(f.ojtSemesterId!==null&&!(await c.query('SELECT 1 FROM "OJTSemesters" WHERE "OJTSemesterID"=$1',[f.ojtSemesterId])).rowCount)throw invalid('OJT semester not found.',404,'OJT_SEMESTER_NOT_FOUND');
  if(f.companyId!==null&&!(await c.query('SELECT 1 FROM "Enterprises" WHERE "EnterpriseID"=$1',[f.companyId])).rowCount)throw invalid('Company not found.',404,'COMPANY_NOT_FOUND');
}
// Rank before filtering by company: reassigned students belong to their latest destination.
const coordinationCte=`WITH latest_coordination AS (
 SELECT DISTINCT ON (co."RegistrationID") co.* FROM "StudentEnterpriseCoordination" co
 JOIN "OJTRegistrations" r ON r."RegistrationID"=co."RegistrationID"
 WHERE ($1::int IS NULL OR r."OJTSemesterID"=$1)
 ORDER BY co."RegistrationID",co."CoordinationID" DESC
), scoped_coordinations AS (
 SELECT co.*,r."OJTSemesterID" AS semester_id,
 CASE WHEN UPPER(co."Decision") IN ('ACCEPTED','ACCEPT','APPROVED') THEN 'ACCEPTED'
 WHEN UPPER(co."Decision") IN ('REJECTED','REJECT') THEN 'REJECTED' ELSE 'PENDING' END AS decision
 FROM "StudentEnterpriseCoordination" co JOIN "OJTRegistrations" r ON r."RegistrationID"=co."RegistrationID"
 WHERE ($1::int IS NULL OR r."OJTSemesterID"=$1) AND ($2::int IS NULL OR co."EnterpriseID"=$2)
)`;
const assignmentCte=`WITH scoped_assignments AS (
 SELECT a.*,r."OJTSemesterID" AS semester_id,r."RegistrationID" AS registration_id,
 COALESCE(UPPER(a."Status"),'ASSIGNED') AS assignment_status
 FROM "InternshipAssignments" a JOIN "StudentEnterpriseCoordination" co ON co."CoordinationID"=a."CoordinationID"
 JOIN "OJTRegistrations" r ON r."RegistrationID"=co."RegistrationID"
 WHERE ($1::int IS NULL OR r."OJTSemesterID"=$1) AND ($2::int IS NULL OR a."EnterpriseID"=$2)
)`;
const acceptanceSql=`${coordinationCte}, latest_totals AS (
 SELECT co.semester_id,co."EnterpriseID" AS company_id,count(*)::int AS "currentStudents",
 count(*) FILTER (WHERE co.decision='PENDING')::int AS pending,
 count(*) FILTER (WHERE co.decision='ACCEPTED')::int AS accepted,
 count(*) FILTER (WHERE co.decision='REJECTED')::int AS rejected
 FROM scoped_coordinations co JOIN latest_coordination lc ON lc."CoordinationID"=co."CoordinationID"
 GROUP BY co.semester_id,co."EnterpriseID"
), attempt_totals AS (
 SELECT semester_id,"EnterpriseID" AS company_id,count(*)::int AS "coordinationAttempts",
 count(*) FILTER (WHERE decision='PENDING')::int AS "pendingAttempts",
 count(*) FILTER (WHERE decision='ACCEPTED')::int AS "acceptedAttempts",
 count(*) FILTER (WHERE decision='REJECTED')::int AS "rejectedAttempts"
 FROM scoped_coordinations GROUP BY semester_id,"EnterpriseID"
)
SELECT a.semester_id AS "ojtSemesterId",t."SemesterCode" AS "semesterCode",a.company_id AS "companyId",e."Name" AS "companyName",
 COALESCE(l."currentStudents",0)::int AS "currentStudents",COALESCE(l.pending,0)::int AS pending,
 COALESCE(l.accepted,0)::int AS accepted,COALESCE(l.rejected,0)::int AS rejected,
 CASE WHEN COALESCE(l.accepted,0)+COALESCE(l.rejected,0)=0 THEN NULL
 ELSE ROUND(100.0*l.accepted/(l.accepted+l.rejected),2)::float8 END AS "acceptanceRate",
 a."coordinationAttempts",a."pendingAttempts",a."acceptedAttempts",a."rejectedAttempts"
 FROM attempt_totals a LEFT JOIN latest_totals l USING(semester_id,company_id)
 JOIN "Enterprises" e ON e."EnterpriseID"=a.company_id JOIN "OJTSemesters" t ON t."OJTSemesterID"=a.semester_id`;
const internshipSql=`${assignmentCte}
SELECT a.semester_id AS "ojtSemesterId",t."SemesterCode" AS "semesterCode",a."EnterpriseID" AS "companyId",e."Name" AS "companyName",
 count(*)::int AS "totalAssignments",
 count(*) FILTER (WHERE a.assignment_status='ASSIGNED')::int AS assigned,
 count(*) FILTER (WHERE a.assignment_status IN ('ACTIVE','IN_PROGRESS'))::int AS active,
 count(*) FILTER (WHERE a.assignment_status='COMPLETED')::int AS completed,
 count(*) FILTER (WHERE a.assignment_status='FAILED')::int AS failed,
 count(*) FILTER (WHERE a.assignment_status IN ('CANCELLED','CANCELED'))::int AS cancelled,
 count(DISTINCT a."StudentID") FILTER (WHERE a.assignment_status NOT IN ('CANCELLED','CANCELED'))::int AS "assignedStudents",
 count(ev."EvaluationID")::int AS "totalResults",
 count(r."ResultID")::int AS "publishedResults",
 count(ev."EvaluationID") FILTER (WHERE r."ResultID" IS NULL)::int AS "unpublishedResults",
 ROUND(AVG(ev."OverallScore"),2)::float8 AS "averageOverallScore"
 FROM scoped_assignments a JOIN "Enterprises" e ON e."EnterpriseID"=a."EnterpriseID"
 JOIN "OJTSemesters" t ON t."OJTSemesterID"=a.semester_id
 LEFT JOIN "InternshipEvaluations" ev ON ev."AssignmentID"=a."AssignmentID" AND ev."Status"='SUBMITTED'
   AND ev."EvaluatedAt" IS NOT NULL AND ev."OverallScore" IS NOT NULL AND a.assignment_status NOT IN ('CANCELLED','CANCELED')
 LEFT JOIN ${officialEvaluationRelation} r ON r."AssignmentID"=a."AssignmentID"
 GROUP BY a.semester_id,t."SemesterCode",a."EnterpriseID",e."Name"`;
const feedbackSql=`${assignmentCte}
SELECT a.semester_id AS "ojtSemesterId",t."SemesterCode" AS "semesterCode",a."EnterpriseID" AS "companyId",e."Name" AS "companyName",
 count(*)::int AS "eligibleAssignments",count(v."EvaluationID")::int AS "evaluationCount",
 count(*) FILTER (WHERE v."EvaluationID" IS NULL)::int AS "missingEvaluations",
 ROUND(100.0*count(v."EvaluationID")/count(*),2)::float8 AS "evaluationCoverageRate",
 ROUND(AVG(v."CompletionScore"),2)::float8 AS "averageCompletionScore",
 ROUND(AVG(v."AttitudeScore"),2)::float8 AS "averageAttitudeScore",
 ROUND(AVG(v."SkillScore"),2)::float8 AS "averageSkillScore",
 ROUND(AVG(v."OverallScore"),2)::float8 AS "averageOverallScore",
 count(v."EvaluationID") FILTER (WHERE NULLIF(btrim(v."Comments"),'') IS NOT NULL)::int AS "commentsCount",
 count(v."EvaluationID") FILTER (WHERE role."RoleCode"='ENTERPRISE')::int AS "enterpriseSubmittedCount",
 count(v."EvaluationID") FILTER (WHERE role."RoleCode" IN ('ADMIN','OJT_COORD'))::int AS "staffEnteredCount",
 MAX(v."EvaluatedAt") AS "lastEvaluatedAt"
 FROM scoped_assignments a JOIN "Enterprises" e ON e."EnterpriseID"=a."EnterpriseID"
 JOIN "OJTSemesters" t ON t."OJTSemesterID"=a.semester_id
 LEFT JOIN "InternshipEvaluations" v ON v."AssignmentID"=a."AssignmentID" AND v."Status"='SUBMITTED' AND v."EvaluatedAt" IS NOT NULL AND v."OverallScore" IS NOT NULL
 LEFT JOIN "Users" u ON u."UserID"=v."EvaluatedBy" LEFT JOIN "Roles" role ON role."RoleID"=u."RoleID"
 WHERE a.assignment_status IN ('ACTIVE','IN_PROGRESS','COMPLETED','FAILED')
 GROUP BY a.semester_id,t."SemesterCode",a."EnterpriseID",e."Name"`;
const reportSql:Record<ReportType,string>={acceptance:acceptanceSql,internships:internshipSql,'enterprise-feedback':feedbackSql};
export async function report(type:ReportType,params:Row,actor:Actor,exportAll=false){
 staff(actor);
 const q=reportQuery(params,exportAll?'export':'report');
 return readTransaction(async c=>{
  await validateScope(c,q.filters);
  const args=[q.filters.ojtSemesterId,q.filters.companyId],sql=reportSql[type];
  // Materialize aggregation once for both the total and page; cap export payloads.
  const pageArgs=exportAll?[...args,10000,0]:[...args,q.limit,q.offset];
  const {total,items:rows}=(await c.query(`WITH report_data AS MATERIALIZED (${sql}), report_page AS (
    SELECT * FROM report_data ORDER BY "ojtSemesterId","companyId" LIMIT $3 OFFSET $4
  ) SELECT (SELECT count(*)::int FROM report_data) AS total,
    COALESCE(jsonb_agg(to_jsonb(report_page) ORDER BY "ojtSemesterId","companyId") FILTER (WHERE "companyId" IS NOT NULL),'[]'::jsonb) AS items
    FROM report_page`,pageArgs)).rows[0];
  if(exportAll&&total>10000)throw invalid('Export exceeds 10000 rows. Narrow the filters.',422,'QHDN_EXPORT_TOO_LARGE');
  if(type==='enterprise-feedback')for(const row of rows)if(row.lastEvaluatedAt!==null)row.lastEvaluatedAt=new Date(row.lastEvaluatedAt).toISOString();
  return {type,filters:q.filters,items:await enrichListRows(c,rows),total,...(exportAll?{}:{page:q.page,limit:q.limit})};
 });
}
const progressSql=`${assignmentCte}, accepted_placements AS (
   SELECT r."StudentID",latest."CoordinationID"
   FROM "OJTRegistrations" r
   LEFT JOIN LATERAL (SELECT co."CoordinationID",co."Decision" FROM "StudentEnterpriseCoordination" co
     WHERE co."RegistrationID"=r."RegistrationID" ORDER BY co."CoordinationID" DESC LIMIT 1) latest ON true
   LEFT JOIN LATERAL (SELECT app."Status" FROM "JobApplications" app
     WHERE app."RegistrationID"=r."RegistrationID" ORDER BY app."ApplicationID" DESC LIMIT 1) application ON latest."Decision" IS NULL
   WHERE r."OJTSemesterID"=$1 AND upper(coalesce(latest."Decision",application."Status")) IN ('ACCEPTED','ACCEPT','APPROVED')
   UNION
   SELECT "StudentID","CoordinationID" FROM "OJTActualReceipts" WHERE "OJTSemesterID"=$1
  ), student_progress AS (
   SELECT a."StudentID",a.semester_id,
    bool_or(a.assignment_status='COMPLETED' OR (ev."Status"='SUBMITTED' AND ev."EvaluatedAt" IS NOT NULL AND ev."OverallScore" IS NOT NULL)) AS finished,
    bool_or(a.assignment_status IN ('ASSIGNED','ACTIVE','IN_PROGRESS')) AS ongoing,
    bool_or(ev."Status"='SUBMITTED' AND ev."EvaluatedAt" IS NOT NULL AND ev."OverallScore" IS NOT NULL) AS evaluated
   FROM scoped_assignments a LEFT JOIN "InternshipEvaluations" ev ON ev."AssignmentID"=a."AssignmentID"
   WHERE a.assignment_status NOT IN ('CANCELLED','CANCELED') GROUP BY a."StudentID",a.semester_id
  ), ongoing_students AS (
   SELECT "StudentID" FROM student_progress WHERE ongoing
   UNION
   SELECT p."StudentID" FROM accepted_placements p
   WHERE NOT EXISTS (SELECT 1 FROM scoped_assignments a WHERE a."CoordinationID"=p."CoordinationID")
  ) SELECT count(*) FILTER(WHERE finished)::int AS completed,
   (SELECT count(*)::int FROM ongoing_students o WHERE NOT EXISTS (
     SELECT 1 FROM student_progress p WHERE p."StudentID"=o."StudentID" AND p.finished)) AS "inProgress",
   count(*) FILTER(WHERE evaluated)::int AS evaluated FROM student_progress`;

export async function dashboardSummary(semesterId:number,actor:Actor) {
  staff(actor);
  return readTransaction(async c=>{
    const {rows:[summary]}=await c.query(`WITH quotas AS (
      SELECT e."EnterpriseID" AS "companyId",e."Name" AS name,e."EnterpriseCode" AS code,e."Industry" AS industry,
        sum(coalesce(p."Capacity",0))::int AS capacity,
        sum(greatest(0,coalesce(p."Capacity",0)-public."RecruitmentOccupiedSlots"(p."PositionID")))::int AS "remainingSlots"
      FROM "InternshipPositions" p JOIN "Enterprises" e USING ("EnterpriseID")
      WHERE p."OJTSemesterID"=$1 AND p."DeletedAt" IS NULL AND e."DeletedAt" IS NULL
      GROUP BY e."EnterpriseID"
    )
    SELECT (SELECT row_to_json(progress) FROM (${progressSql}) progress) AS progress,
      coalesce((SELECT json_agg(quotas ORDER BY "companyId") FROM quotas),'[]') AS quotas,
      EXISTS (SELECT 1 FROM "RecruitmentWindows" w
        JOIN "AcademicPeriods" opening ON opening."AcademicPeriodID"=term."AcademicPeriodID"
        WHERE opening."Kind"='SEMESTER' AND (w."StartsAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
          BETWEEN opening."StartDate" AND opening."EndDate") AS "hasRecruitmentRounds"
    FROM "OJTSemesters" term WHERE term."OJTSemesterID"=$1`,[semesterId,null]);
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
