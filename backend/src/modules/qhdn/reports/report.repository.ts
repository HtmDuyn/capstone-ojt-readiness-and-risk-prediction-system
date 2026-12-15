import type { PoolClient } from 'pg';
import { officialEvaluationRelation } from '../../ojt-results/results/official-evaluation';

export type ReportType='acceptance'|'internships'|'enterprise-feedback';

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

const assignmentCte=(semesterSql = 'r."OJTSemesterID"')=>`WITH scoped_assignments AS (
 SELECT a.*,${semesterSql} AS semester_id,r."RegistrationID" AS registration_id,
 COALESCE(UPPER(a."Status"),'ASSIGNED') AS assignment_status
 FROM "InternshipAssignments" a JOIN "StudentEnterpriseCoordination" co ON co."CoordinationID"=a."CoordinationID"
 JOIN "OJTRegistrations" r ON r."RegistrationID"=co."RegistrationID"
 WHERE ($1::int IS NULL OR ${semesterSql}=$1) AND ($2::int IS NULL OR a."EnterpriseID"=$2)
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

const internshipSql=`${assignmentCte('COALESCE(a."OfficialOJTSemesterID",r."OJTSemesterID")')}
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

const feedbackSql=`${assignmentCte()}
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

const progressSql=`${assignmentCte()}, accepted_placements AS (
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

export const findReportSemester = (c:PoolClient, params:any[]) =>
  c.query('SELECT 1 FROM "OJTSemesters" WHERE "OJTSemesterID"=$1', params);

export const findReportCompany = (c:PoolClient, params:any[]) =>
  c.query('SELECT 1 FROM "Enterprises" WHERE "EnterpriseID"=$1', params);

// Older recruitment rounds without an official term belong to the next regular semester.
export const gradingProgressSql = `
  WITH assigned_progress AS (
    SELECT * FROM (${internshipSql}) progress WHERE "assignedStudents">0
  ), previous_recruiting_period AS (
    SELECT source."AcademicPeriodID"
    FROM "OJTSemesters" target JOIN "AcademicPeriods" official USING ("AcademicPeriodID")
    JOIN "AcademicPeriods" source ON source."Kind"='SEMESTER' AND source."EndDate"<official."StartDate"
    WHERE target."OJTSemesterID"=$1
    ORDER BY source."EndDate" DESC,source."AcademicPeriodID" DESC LIMIT 1
  ), company_ids AS (
    SELECT "companyId" FROM assigned_progress
    UNION
    SELECT post."EnterpriseID" FROM "RecruitmentPosts" post
    JOIN "Enterprises" company ON company."EnterpriseID"=post."EnterpriseID" AND company."DeletedAt" IS NULL
    JOIN "OJTSemesters" source_term ON source_term."OJTSemesterID"=post."OJTSemesterID"
    LEFT JOIN "RecruitmentWindows" round ON round."WindowID"=post."WindowID"
    WHERE post."PublishedAt" IS NOT NULL AND post."Status" IN ('PUBLISHED','CLOSED','ARCHIVED')
      AND ($2::int IS NULL OR post."EnterpriseID"=$2)
      AND (round."OfficialOJTSemesterID"=$1 OR (round."OfficialOJTSemesterID" IS NULL
        AND COALESCE(round."AcademicPeriodID",source_term."AcademicPeriodID")=(SELECT "AcademicPeriodID" FROM previous_recruiting_period)))
  )
  SELECT ids."companyId", company."Name" AS "companyName",
    COALESCE(progress."assignedStudents",0) AS "assignedStudents",
    COALESCE(progress."totalResults",0) AS "totalResults",
    COALESCE(progress."publishedResults",0) AS "publishedResults"
  FROM company_ids ids JOIN "Enterprises" company ON company."EnterpriseID"=ids."companyId"
  LEFT JOIN assigned_progress progress USING ("companyId")`;

export const findReportPage = (c:PoolClient, type:ReportType, params:any[]) =>
  c.query(`WITH report_data AS MATERIALIZED (${reportSql[type]}), report_page AS (
    SELECT * FROM report_data ORDER BY "ojtSemesterId","companyId" LIMIT $3 OFFSET $4
  ) SELECT (SELECT count(*)::int FROM report_data) AS total,
    COALESCE(jsonb_agg(to_jsonb(report_page) ORDER BY "ojtSemesterId","companyId") FILTER (WHERE "companyId" IS NOT NULL),'[]'::jsonb) AS items
    FROM report_page`, params);

export const findDashboardSummary = (c:PoolClient, params:any[]) =>
  c.query(`WITH quotas AS (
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
    FROM "OJTSemesters" term WHERE term."OJTSemesterID"=$1`, params);
