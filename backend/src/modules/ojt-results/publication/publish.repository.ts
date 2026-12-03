import type { PoolClient } from 'pg';
import { academicPeriodStatusSql } from '../../academic/calendar/period-status';
import { scoringSemesterJoin } from '../scoring/scoring-semester.repository';

export type PublishResultRow = {
  EvaluationID: number; UserID: number; StudentID: number; StudentStatus: string;
  StudentDeletedAt: Date | null; StudentCode: string; FullName: string; Email: string | null;
  UserStatus: string; EnterpriseName: string; CompletionScore: number | string | null;
  SkillScore: number | string | null; AttitudeScore: number | string | null;
  OverallScore: number | string | null; Comments: string | null; PublishedToStudent: boolean;
};

export const ojtSemesterExists = async (client: PoolClient, semesterId: number) =>
  Boolean((await client.query('SELECT 1 FROM "OJTSemesters" WHERE "OJTSemesterID"=$1', [semesterId])).rowCount);

export const activeOjtSemesterForPublication = async (client: PoolClient, semesterId: number) =>
  Boolean((await client.query(`SELECT 1 FROM "OJTSemesters" term
    JOIN "AcademicPeriods" period USING ("AcademicPeriodID")
    WHERE term."OJTSemesterID"=$1 AND period."Kind"='SEMESTER' AND (${academicPeriodStatusSql('period')})='ACTIVE'
    FOR SHARE OF term, period`, [semesterId])).rowCount);

export const lockPublishableEvaluations = async (client: PoolClient, semesterId: number, evaluationIds: number[] | undefined, publicationType: string) => {
  const values: unknown[] = [semesterId];
  const selectedFilter = evaluationIds ? 'AND ev."EvaluationID"=ANY($2::int[])' : '';
  if (evaluationIds) values.push(evaluationIds);
  return (await client.query<PublishResultRow>(`
    SELECT ev."EvaluationID",u."UserID",s."StudentID",s."Status" AS "StudentStatus",s."DeletedAt" AS "StudentDeletedAt",
      s."StudentCode",u."FullName",u."Email",u."Status" AS "UserStatus",
      e."Name" AS "EnterpriseName",ev."CompletionScore",ev."SkillScore",ev."AttitudeScore",ev."OverallScore",ev."Comments",
      EXISTS(SELECT 1 FROM "Notifications" n WHERE n."UserID"=u."UserID"
        AND n."RelatedEntityType"=$${values.length + 1} AND n."RelatedEntityID"=ev."EvaluationID") AS "PublishedToStudent"
    FROM "InternshipEvaluations" ev
    JOIN "InternshipAssignments" a ON a."AssignmentID"=ev."AssignmentID"
    JOIN "StudentEnterpriseCoordination" co ON co."CoordinationID"=a."CoordinationID"
    ${scoringSemesterJoin()}
    JOIN "Students" s ON s."StudentID"=a."StudentID"
    JOIN "Users" u ON u."UserID"=s."UserID"
    JOIN "Enterprises" e ON e."EnterpriseID"=a."EnterpriseID"
    WHERE scoring_term."OJTSemesterID"=$1 AND ev."Status"='SUBMITTED' AND ev."EvaluatedAt" IS NOT NULL
      AND ev."OverallScore" IS NOT NULL AND UPPER(a."Status") NOT IN ('CANCELLED','CANCELED')
      ${selectedFilter}
    ORDER BY ev."EvaluationID"
    FOR UPDATE OF ev
  `, [...values, publicationType])).rows;
};

export const insertResultNotification = (client: PoolClient, result: PublishResultRow, title: string, text: string, publicationType: string) =>
  client.query(`INSERT INTO "Notifications" ("UserID","Title","Content","Channel","RelatedEntityType","RelatedEntityID","SentAt")
    VALUES ($1,$2,$3,'IN_APP',$4,$5,now())`, [result.UserID, title, text, publicationType, result.EvaluationID]);

export const queueResultEmail = (client: PoolClient, userId: number, email: string, payload: string) =>
  client.query(`INSERT INTO "EmailOutbox" ("UserID","Recipient","EncryptedPayload","ExpiresAt","Kind")
    VALUES ($1,$2,$3,now()+interval '30 days','OJT_RESULT')`, [userId, email, payload]);
