import type { PoolClient } from 'pg';
import { scoringSemesterJoin } from '../scoring/scoring-semester.repository';

export type ResultFilters = {
  status?: string;
  noMatches?: boolean;
  publishedOnly: boolean;
  resultId?: number;
  studentId?: number;
  studentUserId?: number;
  semesterId?: number;
  search?: string;
};

const resultSelect = `SELECT ev.*,a."AssignmentID",a."StudentID",a."EnterpriseID",a."PositionID",
  scoring_term."OJTSemesterID",s."ProgramID",s."StudentCode",u."FullName",e."Name" AS "EnterpriseName",scoring_term."SemesterCode",
  scoring_term."Name" AS "SemesterName",
  scoring_period."PeriodCode" AS "AcademicPeriodCode",scoring_period."Name" AS "AcademicPeriodName",scoring_year."YearCode" AS "AcademicYearCode",
  curriculum."OjtPassScore"::float8 AS "OjtPassScore",
  CASE WHEN curriculum."OjtPassScore" IS NULL THEN NULL
    WHEN ev."OverallScore">=curriculum."OjtPassScore" THEN 'PASSED' ELSE 'FAILED' END AS "CurriculumOutcome",
  publication."SentAt" AS "PublishedAt",publication."NotificationID" IS NOT NULL AS "PublishedToStudent",
  CASE WHEN publication."NotificationID" IS NOT NULL THEN 'PUBLISHED' ELSE 'SUBMITTED' END AS "Status",
  CASE WHEN template."TemplateID" IS NULL THEN NULL ELSE jsonb_build_object('id',template."TemplateID",'code',template."Code",'name',template."Name",'version',template."Version",'criteria',template."Criteria") END AS "EvaluationTemplate"
  FROM "InternshipEvaluations" ev JOIN "InternshipAssignments" a ON a."AssignmentID"=ev."AssignmentID"
  JOIN "StudentEnterpriseCoordination" co ON co."CoordinationID"=a."CoordinationID"
  JOIN "Students" s ON s."StudentID"=a."StudentID" JOIN "Users" u ON u."UserID"=s."UserID"
  LEFT JOIN "TrainingPrograms" curriculum ON curriculum."ProgramID"=s."ProgramID"
  JOIN "Enterprises" e ON e."EnterpriseID"=a."EnterpriseID" JOIN "OJTSemesters" t ON t."OJTSemesterID"=co."OJTSemesterID"
  ${scoringSemesterJoin()}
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
