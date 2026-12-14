import type { PoolClient } from 'pg';
import { scoringSemesterJoin } from '../scoring/scoring-semester.repository';
import { ojtFailureConditionsSql, ojtOutcomeSql } from '../scoring/scoring.repository';

export type ResultFilters = {
  status?: string;
  outcome?: string;
  useCurriculumOutcome?: boolean;
  noMatches?: boolean;
  publishedOnly: boolean;
  resultId?: number;
  studentId?: number;
  studentUserId?: number;
  semesterId?: number;
  search?: string;
};

export async function transcriptResultPage(client:PoolClient,filter:ResultFilters,exportAll:boolean,limit:number,offset:number) {
  const args:unknown[]=[],conditions:string[]=[`latest."Status" IN ('PASSED','FAILED')`];
  const add=(condition:string,value:unknown)=>{args.push(value);conditions.push(condition.replace('?',`$${args.length}`));};
  if(filter.outcome)add('latest."Status"=?',filter.outcome);
  if(filter.studentId!==undefined)add('latest."StudentID"=?',filter.studentId);
  if(filter.studentUserId!==undefined)add('latest."UserID"=?',filter.studentUserId);
  if(filter.resultId!==undefined)add('latest."ResultID"=?',filter.resultId);
  if(filter.semesterId!==undefined)add('latest."SemesterPeriodID"=(SELECT "AcademicPeriodID" FROM "OJTSemesters" WHERE "OJTSemesterID"=?)',filter.semesterId);
  if(filter.search!==undefined){args.push('%'+filter.search+'%');conditions.push(`(latest."StudentCode" ILIKE $${args.length} OR latest."FullName" ILIKE $${args.length})`);}
  const base=`WITH latest AS (
    SELECT DISTINCT ON (h."StudentID",COALESCE(parent."AcademicPeriodID",period."AcademicPeriodID"))
      h.*,s."StudentCode",s."ProgramID",s."UserID",u."FullName",period."PeriodCode" AS "AcademicPeriodCode",period."Name" AS "AcademicPeriodName",
      year."YearCode" AS "AcademicYearCode",COALESCE(parent."AcademicPeriodID",period."AcademicPeriodID") AS "SemesterPeriodID"
    FROM "StudentCourseResults" h JOIN "Courses" course USING ("CourseID")
    JOIN "Students" s ON s."StudentID"=h."StudentID" JOIN "Users" u ON u."UserID"=s."UserID"
    LEFT JOIN "AcademicPeriods" period ON period."AcademicPeriodID"=h."AcademicPeriodID"
    LEFT JOIN "AcademicPeriods" parent ON period."Kind"='BLOCK3' AND parent."AcademicPeriodID"=period."ParentPeriodID"
    LEFT JOIN "AcademicYears" year ON year."AcademicYearID"=COALESCE(period."AcademicYearID",h."AcademicYearID")
    WHERE upper(btrim(course."CourseCode"))='OJT202' AND s."DeletedAt" IS NULL
    ORDER BY h."StudentID",COALESCE(parent."AcademicPeriodID",period."AcademicPeriodID"),h."AttemptNumber" DESC,period."StartDate" DESC,h."ResultID" DESC
  ),filtered AS (SELECT * FROM latest${conditions.length?' WHERE '+conditions.join(' AND '):''})`;
  const total=(await client.query(`${base} SELECT count(*)::int AS total FROM filtered`,args)).rows[0].total;
  const rows=(await client.query(`${base} SELECT * FROM filtered ORDER BY "StudentCode","SemesterPeriodID" DESC NULLS LAST,"ResultID" DESC${exportAll?'':` LIMIT $${args.length+1} OFFSET $${args.length+2}`}`,exportAll?args:[...args,limit,offset])).rows;
  return {total,rows};
}

// Published transcript outcomes remain authoritative when grading rules change.
const displayedOutcomeSql = `CASE
  WHEN publication."NotificationID" IS NOT NULL AND ojt_history."Status" IN ('PASSED','FAILED')
    THEN ojt_history."Status"
  ELSE ${ojtOutcomeSql()} END`;

const { belowThreshold, zeroCriterion } = ojtFailureConditionsSql();

const resultSelect = `SELECT ev.*,a."AssignmentID",a."StudentID",a."EnterpriseID",a."PositionID",
  scoring_term."OJTSemesterID",s."ProgramID",s."StudentCode",u."FullName",e."Name" AS "EnterpriseName",scoring_term."SemesterCode",
  scoring_term."Name" AS "SemesterName",
  scoring_period."PeriodCode" AS "AcademicPeriodCode",scoring_period."Name" AS "AcademicPeriodName",scoring_year."YearCode" AS "AcademicYearCode",
  publication."SentAt" AS "PublishedAt",publication."NotificationID" IS NOT NULL AS "PublishedToStudent",ojt_history."Status" AS "Outcome",
  curriculum."OjtPassScore"::float8 AS "OjtPassScore",
  ${displayedOutcomeSql} AS "CurriculumOutcome",
  array_remove(ARRAY[
    CASE WHEN ${belowThreshold} THEN 'BELOW_THRESHOLD' END,
    CASE WHEN ${zeroCriterion} THEN 'ZERO_WEIGHTED_CRITERION' END
  ], NULL) AS "FailureReasons",
  CASE WHEN publication."NotificationID" IS NOT NULL THEN 'PUBLISHED' ELSE 'SUBMITTED' END AS "Status",
  CASE WHEN template."TemplateID" IS NULL THEN NULL ELSE jsonb_build_object('id',template."TemplateID",'code',template."Code",'name',template."Name",'version',template."Version",'criteria',template."Criteria") END AS "EvaluationTemplate"
  FROM "InternshipEvaluations" ev JOIN "InternshipAssignments" a ON a."AssignmentID"=ev."AssignmentID"
  JOIN "StudentEnterpriseCoordination" co ON co."CoordinationID"=a."CoordinationID"
  JOIN "Students" s ON s."StudentID"=a."StudentID" JOIN "Users" u ON u."UserID"=s."UserID"
  LEFT JOIN "TrainingPrograms" curriculum ON curriculum."ProgramID"=s."ProgramID"
  JOIN "Enterprises" e ON e."EnterpriseID"=a."EnterpriseID" JOIN "OJTSemesters" t ON t."OJTSemesterID"=co."OJTSemesterID"
  ${scoringSemesterJoin()}
  LEFT JOIN LATERAL (
    SELECT history."Status" FROM "StudentCourseResults" history
    JOIN "Courses" course ON course."CourseID"=history."CourseID"
    JOIN "AcademicPeriods" recorded_period ON recorded_period."AcademicPeriodID"=history."AcademicPeriodID"
    WHERE history."StudentID"=s."StudentID" AND upper(btrim(course."CourseCode"))='OJT202'
      AND CASE WHEN recorded_period."Kind"='BLOCK3' THEN recorded_period."ParentPeriodID" ELSE recorded_period."AcademicPeriodID" END=scoring_term."AcademicPeriodID"
    ORDER BY history."AttemptNumber" DESC,recorded_period."StartDate" DESC NULLS LAST,history."ResultID" DESC
    LIMIT 1
  ) ojt_history ON true
  LEFT JOIN "AcademicPeriods" scoring_period ON scoring_period."AcademicPeriodID"=scoring_term."AcademicPeriodID"
  LEFT JOIN "AcademicYears" scoring_year ON scoring_year."AcademicYearID"=scoring_period."AcademicYearID"
  LEFT JOIN LATERAL (SELECT n."NotificationID",n."SentAt" FROM "Notifications" n
    WHERE n."UserID"=u."UserID" AND n."RelatedEntityType"='OJT_RESULT_PUBLISHED'
      AND n."RelatedEntityID"=ev."EvaluationID" ORDER BY n."NotificationID" LIMIT 1) publication ON true
  LEFT JOIN "AssessmentTemplates" template ON template."TemplateID"=ev."TemplateID"`;

const buildQuery = (filter: ResultFilters) => {
  const args: unknown[] = [];
  const conditions = [`ev."Status"='SUBMITTED' AND ev."EvaluatedAt" IS NOT NULL AND ev."OverallScore" IS NOT NULL AND UPPER(a."Status") NOT IN ('CANCELLED','CANCELED')`];
  const add = (column: string, value: unknown) => { args.push(value); conditions.push(`${column}=$${args.length}`); };
  if (filter.noMatches) conditions.push('false');
  else if (filter.status) add(`CASE WHEN publication."NotificationID" IS NOT NULL THEN 'PUBLISHED' ELSE 'SUBMITTED' END`, filter.status);
  if (filter.publishedOnly) conditions.push('publication."NotificationID" IS NOT NULL');
  if (filter.outcome) add(filter.useCurriculumOutcome
    ? displayedOutcomeSql
    : 'ojt_history."Status"', filter.outcome);
  if (filter.resultId !== undefined) add('ev."EvaluationID"', filter.resultId);
  if (filter.studentId !== undefined) add('a."StudentID"', filter.studentId);
  if (filter.studentUserId !== undefined) add('s."UserID"', filter.studentUserId);
  if (filter.semesterId !== undefined) add('scoring_term."OJTSemesterID"', filter.semesterId);
  if (filter.search !== undefined) { args.push('%' + filter.search + '%'); conditions.push(`(s."StudentCode" ILIKE $${args.length} OR u."FullName" ILIKE $${args.length})`); }
  return { sql: resultSelect + ' WHERE ' + conditions.join(' AND '), args };
};

export const countResultRows = async (client: PoolClient, filter: ResultFilters) => {
  const { sql, args } = buildQuery(filter);
  return (await client.query<{ total: number }>(`SELECT count(*)::int AS total FROM (${sql}) data`, args)).rows[0].total;
};

export const findResultRows = async (client: PoolClient, filter: ResultFilters, exportAll: boolean, limit: number, offset: number) => {
  const { sql, args } = buildQuery(filter);
  const order = 'ev."EvaluatedAt" DESC,ev."EvaluationID" DESC';
  return (await client.query(sql + ' ORDER BY ' + order + (exportAll ? '' : ` LIMIT $${args.length + 1} OFFSET $${args.length + 2}`),
    exportAll ? args : [...args, limit, offset])).rows;
};
