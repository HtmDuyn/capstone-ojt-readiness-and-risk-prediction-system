import type { PoolClient } from 'pg';

export const semesterExists = async (c: PoolClient, id: number) => (await c.query('SELECT 1 FROM "OJTSemesters" WHERE "OJTSemesterID"=$1', [id])).rowCount;

export const listTemplates = async (c: PoolClient, semesterId: number | null) => (await c.query(`SELECT t.* FROM "AssessmentTemplates" t WHERE ($1::int IS NULL OR t."OJTSemesterID" IS NULL OR t."OJTSemesterID"=$1) ORDER BY t."PublishedAt" DESC NULLS LAST,t."TemplateID" DESC`, [semesterId])).rows;

export const listSemesters = async (c: PoolClient) => (await c.query(`SELECT o."OJTSemesterID" AS id,o."SemesterCode" AS code,o."Name" AS name,o."StartDate" AS "startDate",o."EndDate" AS "endDate",o."Status" AS status FROM "OJTSemesters" o ORDER BY o."StartDate",o."OJTSemesterID"`)).rows;

export const currentSemesterId = async (c: PoolClient) => (await c.query(`SELECT o."OJTSemesterID" FROM "OJTSemesters" o WHERE o."StartDate"<=(statement_timestamp() AT TIME ZONE 'Asia/Saigon')::date AND (o."EndDate" IS NULL OR o."EndDate">=(statement_timestamp() AT TIME ZONE 'Asia/Saigon')::date) ORDER BY o."StartDate" DESC LIMIT 1`)).rows[0]?.OJTSemesterID ?? null;

export const assignmentEnterprise = async (c: PoolClient, id: number) => (await c.query(`SELECT co."OJTSemesterID",a."EnterpriseID" FROM "InternshipAssignments" a JOIN "StudentEnterpriseCoordination" co USING("CoordinationID") WHERE a."AssignmentID"=$1`, [id])).rows[0];

export const selectedTemplate = async (c: PoolClient, semesterId: number) => (await c.query(gradingCriteriaSelection('$1'), [semesterId])).rows[0];

export const assignmentTemplate = async (c: PoolClient, assignmentId: number) => (await c.query(`SELECT selected.*
    FROM "InternshipAssignments" assignment
    JOIN "StudentEnterpriseCoordination" coordination ON coordination."CoordinationID"=assignment."CoordinationID"
    JOIN "OJTRegistrations" registration ON registration."RegistrationID"=coordination."RegistrationID"
    LEFT JOIN "JobApplications" application ON application."ApplicationID"=coordination."ApplicationID"
    LEFT JOIN "RecruitmentPosts" post ON post."PostID"=application."PostID"
    LEFT JOIN "OJTRegistrationWindows" intake ON intake."WindowID"=registration."WindowID"
    LEFT JOIN "RecruitmentWindows" recruitment ON recruitment."WindowID"=COALESCE(post."WindowID",intake."RecruitmentRoundID")
      AND recruitment."OJTSemesterID"=registration."OJTSemesterID"
    JOIN LATERAL (${roundGradingCriteriaSelection('COALESCE(assignment."OfficialOJTSemesterID",registration."OJTSemesterID")','assignment."EnterpriseID"','recruitment."WindowID"')}) selected ON true
    WHERE assignment."AssignmentID"=$1`, [assignmentId])).rows[0];

export const lockTemplateVersion = async (c: PoolClient) => c.query('SELECT pg_advisory_xact_lock(hashtext(\'ojt-grading-criteria\'))');

export const latestTemplate = async (c: PoolClient) => (await c.query(`SELECT * FROM "AssessmentTemplates" WHERE "OJTSemesterID" IS NULL ORDER BY "Version" DESC LIMIT 1`,[])).rows[0];

export const createTemplate = async (c: PoolClient, version: number, name: string, criteria: unknown, userId: number, reason: string) => (await c.query(`INSERT INTO "AssessmentTemplates" ("Code","Version","Name","Criteria","Status","CreatedBy","PublishedAt","OJTSemesterID","EffectiveFrom","Reason") VALUES ('OJT-GLOBAL',$1,$2,$3,'PUBLISHED',$4,clock_timestamp(),NULL,NULL,$5) RETURNING *`,[version,name,JSON.stringify(criteria),userId,reason])).rows[0];

export const auditTemplate = async (c: PoolClient, userId: number, templateId: number, reason: string) => c.query(`INSERT INTO "AuditLogs" ("UserID","Action","EntityType","EntityID","Detail") VALUES ($1,'SET_OJT_GRADING_CRITERIA','AssessmentTemplates',$2,$3)`,[userId,templateId,reason]);

export function gradingCriteriaSelection(semesterSql: string) {
  return `SELECT chosen.* FROM (
    SELECT global_template.*,1 AS "GlobalPriority",global_template."PublishedAt" AS "SelectionTime"
      FROM "AssessmentTemplates" global_template
      WHERE global_template."OJTSemesterID" IS NULL AND global_template."Status"='PUBLISHED'
        AND global_template."PublishedAt"<=statement_timestamp()
    UNION ALL
    SELECT legacy.*,0 AS "GlobalPriority",COALESCE(legacy."EffectiveFrom",source."StartDate")::timestamptz AS "SelectionTime"
      FROM "AssessmentTemplates" legacy
      JOIN "OJTSemesters" source ON source."OJTSemesterID"=legacy."OJTSemesterID"
      JOIN "OJTSemesters" target ON target."OJTSemesterID"=${semesterSql}
      WHERE legacy."OJTSemesterID" IS NOT NULL AND legacy."Status"='PUBLISHED'
        AND COALESCE(legacy."EffectiveFrom",source."StartDate")<=CASE
          WHEN target."StartDate"<=(statement_timestamp() AT TIME ZONE 'Asia/Saigon')::date
            AND (target."EndDate" IS NULL OR target."EndDate">=(statement_timestamp() AT TIME ZONE 'Asia/Saigon')::date)
          THEN (statement_timestamp() AT TIME ZONE 'Asia/Saigon')::date
          ELSE target."StartDate"
        END
        AND NOT EXISTS (SELECT 1 FROM "AssessmentTemplates" active_global
          WHERE active_global."OJTSemesterID" IS NULL AND active_global."Status"='PUBLISHED'
            AND active_global."PublishedAt"<=statement_timestamp())
  ) chosen
  ORDER BY chosen."GlobalPriority" DESC,chosen."SelectionTime" DESC,chosen."Version" DESC,chosen."TemplateID" DESC
  LIMIT 1`;
}

export function roundGradingCriteriaSelection(semesterSql: string, enterpriseSql: string, roundSql: string) {
  return `SELECT round_template.* FROM "AssessmentTemplates" round_template
    WHERE round_template."TemplateID"=COALESCE(
      (SELECT cohort_evaluation."TemplateID"
        FROM "InternshipEvaluations" cohort_evaluation
        JOIN "InternshipAssignments" cohort_assignment ON cohort_assignment."AssignmentID"=cohort_evaluation."AssignmentID"
        JOIN "StudentEnterpriseCoordination" cohort_coordination ON cohort_coordination."CoordinationID"=cohort_assignment."CoordinationID"
        JOIN "OJTRegistrations" cohort_registration ON cohort_registration."RegistrationID"=cohort_coordination."RegistrationID"
        LEFT JOIN "JobApplications" cohort_application ON cohort_application."ApplicationID"=cohort_coordination."ApplicationID"
        LEFT JOIN "RecruitmentPosts" cohort_post ON cohort_post."PostID"=cohort_application."PostID"
        LEFT JOIN "OJTRegistrationWindows" cohort_intake ON cohort_intake."WindowID"=cohort_registration."WindowID"
        LEFT JOIN "RecruitmentWindows" cohort_round ON cohort_round."WindowID"=COALESCE(cohort_post."WindowID",cohort_intake."RecruitmentRoundID")
          AND cohort_round."OJTSemesterID"=cohort_registration."OJTSemesterID"
        WHERE cohort_assignment."EnterpriseID"=${enterpriseSql}
          AND COALESCE(cohort_assignment."OfficialOJTSemesterID",cohort_registration."OJTSemesterID")=${semesterSql}
          AND cohort_round."WindowID" IS NOT DISTINCT FROM ${roundSql}
          AND cohort_evaluation."Status"='SUBMITTED' AND cohort_evaluation."TemplateID" IS NOT NULL
        ORDER BY cohort_evaluation."EvaluatedAt" ASC NULLS LAST,cohort_evaluation."EvaluationID" ASC
        LIMIT 1
      ),
      (SELECT current_template."TemplateID" FROM (${gradingCriteriaSelection(semesterSql)}) current_template)
    )`;
}
