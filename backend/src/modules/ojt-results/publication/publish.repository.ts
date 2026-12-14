import type { PoolClient } from 'pg';
import { academicPeriodStatusSql } from '../../academic/calendar/period-status';
import { scoringSemesterJoin } from '../scoring/scoring-semester.repository';
import { courseProgramSemesterSql } from '../../students/profiles/student-semester.sql';
import { ojtOutcomeSql } from '../scoring/scoring.repository';

export type PublishResultRow = {
  EvaluationID: number; UserID: number; StudentID: number; StudentStatus: string;
  StudentDeletedAt: Date | null; StudentCode: string; FullName: string; Email: string | null;
  UserStatus: string; EnterpriseName: string; CompletionScore: number | string | null;
  SkillScore: number | string | null; AttitudeScore: number | string | null;
  OverallScore: number | string | null; Comments: string | null; PublishedToStudent: boolean;
  AcademicPeriodID: number | null; AcademicYearID: number | null;
  EnrollmentPeriodID: number | null; OjtPassScore: number | string | null;
  CurriculumOutcome:'PASSED'|'FAILED'|null;
};

export const ojtSemesterExists = async (client: PoolClient, semesterId: number) =>
  Boolean((await client.query('SELECT 1 FROM "OJTSemesters" WHERE "OJTSemesterID"=$1', [semesterId])).rowCount);

export const eligibleOjtSemesterForPublication = async (client: PoolClient, semesterId: number) =>
  Boolean((await client.query(`SELECT 1 FROM "OJTSemesters" term
    JOIN "AcademicPeriods" period USING ("AcademicPeriodID")
    WHERE term."OJTSemesterID"=$1 AND period."Kind"='SEMESTER' AND (${academicPeriodStatusSql('period')}) IN ('PLANNED','ACTIVE','CLOSED')
    FOR SHARE OF term, period`, [semesterId])).rowCount);

export const lockPublishableEvaluations = async (client: PoolClient, semesterId: number, evaluationIds: number[] | undefined, publicationType: string) => {
  const values: unknown[] = [semesterId];
  const selectedFilter = evaluationIds ? 'AND ev."EvaluationID"=ANY($2::int[])' : '';
  if (evaluationIds) values.push(evaluationIds);
  return (await client.query<PublishResultRow>(`
    SELECT ev."EvaluationID",u."UserID",s."StudentID",s."Status" AS "StudentStatus",s."DeletedAt" AS "StudentDeletedAt",
      s."StudentCode",u."FullName",u."Email",u."Status" AS "UserStatus",
      e."Name" AS "EnterpriseName",ev."CompletionScore",ev."SkillScore",ev."AttitudeScore",ev."OverallScore",ev."Comments",
      scoring_period."AcademicPeriodID",scoring_period."AcademicYearID",program."OjtPassScore",
      ${ojtOutcomeSql('ev','program')} AS "CurriculumOutcome",
      CASE WHEN enrollment_period."Kind"='BLOCK3' THEN enrollment_period."ParentPeriodID" ELSE enrollment_period."AcademicPeriodID" END AS "EnrollmentPeriodID",
      EXISTS(SELECT 1 FROM "Notifications" n WHERE n."UserID"=u."UserID"
        AND n."RelatedEntityType"=$${values.length + 1} AND n."RelatedEntityID"=ev."EvaluationID") AS "PublishedToStudent"
    FROM "InternshipEvaluations" ev
    JOIN "InternshipAssignments" a ON a."AssignmentID"=ev."AssignmentID"
    JOIN "StudentEnterpriseCoordination" co ON co."CoordinationID"=a."CoordinationID"
    ${scoringSemesterJoin()}
    JOIN "Students" s ON s."StudentID"=a."StudentID"
    LEFT JOIN "TrainingPrograms" program ON program."ProgramID"=s."ProgramID"
    LEFT JOIN "AssessmentTemplates" template ON template."TemplateID"=ev."TemplateID"
    LEFT JOIN "AcademicPeriods" scoring_period ON scoring_period."AcademicPeriodID"=scoring_term."AcademicPeriodID"
    LEFT JOIN "OJTSemesters" enrollment_term ON enrollment_term."OJTSemesterID"=co."OJTSemesterID"
    LEFT JOIN "AcademicPeriods" enrollment_period ON enrollment_period."AcademicPeriodID"=enrollment_term."AcademicPeriodID"
    JOIN "Users" u ON u."UserID"=s."UserID"
    JOIN "Enterprises" e ON e."EnterpriseID"=a."EnterpriseID"
    WHERE scoring_term."OJTSemesterID"=$1 AND ev."Status"='SUBMITTED' AND ev."EvaluatedAt" IS NOT NULL
      AND ev."OverallScore" IS NOT NULL AND UPPER(a."Status") NOT IN ('CANCELLED','CANCELED')
      ${selectedFilter}
    ORDER BY ev."EvaluationID"
    FOR UPDATE OF ev
  `, [...values, publicationType])).rows;
};

export const lockPublicationStudent = async (client:PoolClient,studentId:number) =>
 (await client.query('SELECT "StudentID" FROM "Students" WHERE "StudentID"=$1 AND "DeletedAt" IS NULL FOR UPDATE',[studentId])).rows[0];

export const publicationOjtCourses = async (client:PoolClient,studentId:number) =>
 (await client.query<{CourseID:number;stage:number|null}>(`SELECT course."CourseID",${courseProgramSemesterSql('$1','course."CourseID"')} AS stage
 FROM "Courses" course WHERE upper(btrim(course."CourseCode"))='OJT202'`,[studentId])).rows;

export type OjtHistoryRow={ResultID:number;AcademicPeriodID:number|null;SemesterPeriodID:number|null;AttemptNumber:number;
 Status:string|null;Score:string|number|null;SourceReference:string|null;OJTResultID:number|null};

export const lockPublicationHistory = async (client:PoolClient,studentId:number,courseId:number) =>
 (await client.query<OjtHistoryRow>(`SELECT history.*,
 CASE WHEN period."Kind"='BLOCK3' THEN period."ParentPeriodID" ELSE period."AcademicPeriodID" END AS "SemesterPeriodID"
 FROM "StudentCourseResults" history LEFT JOIN "AcademicPeriods" period ON period."AcademicPeriodID"=history."AcademicPeriodID"
 WHERE history."StudentID"=$1 AND history."CourseID"=$2
 ORDER BY history."AttemptNumber" DESC,period."StartDate" DESC NULLS LAST,history."ResultID" DESC FOR UPDATE OF history`,[studentId,courseId])).rows;

export type PublicationGrade={studentId:number;courseId:number;semester:number|null;periodId:number;yearId:number|null;
 attempt:number;score:number;status:'PASSED'|'FAILED';source:string;actorId:number};

export const updatePublicationGrade = async (client:PoolClient,id:number,grade:PublicationGrade) =>
 (await client.query(`UPDATE "StudentCourseResults" SET "SemesterTaken"=$2,"AcademicPeriodID"=$3,"AcademicYearID"=$4,
 "AttemptNumber"=$5,"Score"=$6::numeric,"Status"=$7::varchar,"SourceReference"=$8,"RecordedBy"=$9,
 "Grade"=CASE WHEN "Score"=$6::numeric AND "Status"=$7::varchar THEN "Grade" END,
 "GradePoints"=CASE WHEN "Score"=$6::numeric AND "Status"=$7::varchar THEN "GradePoints" END,"UpdatedAt"=clock_timestamp()
 WHERE "ResultID"=$1 RETURNING *`,[id,grade.semester,grade.periodId,grade.yearId,grade.attempt,grade.score,grade.status,grade.source,grade.actorId])).rows[0];

export const insertPublicationGrade = async (client:PoolClient,grade:PublicationGrade) =>
 (await client.query(`INSERT INTO "StudentCourseResults"
 ("StudentID","CourseID","SemesterTaken","AcademicPeriodID","AcademicYearID","AttemptNumber","Score","Status","SourceReference","RecordedBy")
 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
 [grade.studentId,grade.courseId,grade.semester,grade.periodId,grade.yearId,grade.attempt,grade.score,grade.status,grade.source,grade.actorId])).rows[0];

export const insertResultNotification = (client: PoolClient, result: PublishResultRow, title: string, text: string, publicationType: string) =>
  client.query(`INSERT INTO "Notifications" ("UserID","Title","Content","Channel","RelatedEntityType","RelatedEntityID","SentAt")
    VALUES ($1,$2,$3,'IN_APP',$4,$5,now())`, [result.UserID, title, text, publicationType, result.EvaluationID]);

export const queueResultEmail = (client: PoolClient, userId: number, email: string, payload: string) =>
  client.query(`INSERT INTO "EmailOutbox" ("UserID","Recipient","EncryptedPayload","ExpiresAt","Kind")
    VALUES ($1,$2,$3,now()+interval '30 days','OJT_RESULT')`, [userId, email, payload]);
