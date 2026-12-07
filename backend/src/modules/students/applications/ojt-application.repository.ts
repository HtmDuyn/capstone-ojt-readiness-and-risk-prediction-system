import type { PoolClient } from 'pg';
import { latestOjt202PassedSql } from '../../eligibility/official-results/frontend-results.repository';

export const ojtPassed = async (c:PoolClient,studentId:number) => (await c.query(`SELECT ${latestOjt202PassedSql('s')} AS "hasPassedOjt" FROM "Students" s WHERE s."StudentID"=$1`,[studentId])).rows[0];

export function hasPendingJobApplicationSql(student: string, semester: string, deadline: 'open' | 'expired' = 'open') {
  const expired = `(rw."CampaignID" IS NOT NULL AND rw."ResultsEndsAt" IS NOT NULL AND rw."ResultsEndsAt"<=clock_timestamp())`;
  return `EXISTS (
    SELECT 1 FROM "JobApplications" app
    LEFT JOIN "RecruitmentPosts" post ON post."PostID"=app."PostID"
    LEFT JOIN "RecruitmentWindows" rw ON rw."WindowID"=post."WindowID"
    WHERE app."StudentID"=${student} AND app."OJTSemesterID"=${semester}
      AND app."Status" IN ('SUBMITTED','REVIEWING','INTERVIEW','OFFERED')
      AND ${deadline === 'expired' ? expired : `NOT ${expired}`}
  )`;
}

export async function hasPendingJobApplication(c: PoolClient, studentId: number, semesterId: number, deadline: 'open' | 'expired' = 'open') {
  const { rows } = await c.query(`SELECT ${hasPendingJobApplicationSql('$1', '$2', deadline)} AS pending`, [studentId, semesterId]);
  return rows[0].pending as boolean;
}

export const applicationProgress = async (c:PoolClient,studentId:number,semesterId:number) => (await c.query(`SELECT
 (EXISTS(SELECT 1 FROM "StudentEnterpriseCoordination" co JOIN "OJTRegistrations" r USING("RegistrationID")
 WHERE r."StudentID"=$1 AND co."OJTSemesterID"=$2 AND upper(co."Decision") IN ('ACCEPTED','ACCEPT','APPROVED'))
 OR EXISTS(SELECT 1 FROM "JobApplications" app WHERE app."StudentID"=$1 AND app."OJTSemesterID"=$2 AND app."Status"='ACCEPTED')
 OR EXISTS(SELECT 1 FROM "OJTActualReceipts" receipt WHERE receipt."StudentID"=$1 AND receipt."OJTSemesterID"=$2)) AS "hasAcceptedApplication",
 EXISTS(SELECT 1 FROM "InternshipAssignments" a JOIN "StudentEnterpriseCoordination" co USING("CoordinationID")
 WHERE a."StudentID"=$1 AND co."OJTSemesterID"=$2 AND COALESCE(upper(a."Status"),'ASSIGNED') NOT IN ('CANCELLED','CANCELED')) AS "hasAssignment",
 EXISTS(SELECT 1 FROM "StudentEnterpriseCoordination" co JOIN "OJTRegistrations" r USING("RegistrationID")
 WHERE r."StudentID"=$1 AND co."OJTSemesterID"=$2
 AND (co."Source" IN ('QHDN_COORDINATION','QHDN_APPLICATION') OR (co."Source"='STUDENT_APPLICATION' AND EXISTS (
   SELECT 1 FROM "AuditLogs" log WHERE log."EntityType"='StudentEnterpriseCoordination'
   AND log."EntityID"=co."CoordinationID" AND log."Action" IN ('COORDINATE','REASSIGN')
 )))) AS "hasQhdnCoordination",
 (${hasPendingJobApplicationSql('$1', '$2')}
 OR EXISTS(SELECT 1 FROM "OJTRegistrations" r
   JOIN LATERAL (SELECT co."Decision",co."ApplicationID" FROM "StudentEnterpriseCoordination" co
     WHERE co."RegistrationID"=r."RegistrationID" ORDER BY co."CoordinationID" DESC LIMIT 1) latest ON true
   WHERE r."StudentID"=$1 AND r."OJTSemesterID"=$2 AND latest."ApplicationID" IS NULL
     AND COALESCE(upper(latest."Decision"),'PENDING') IN ('PENDING','WAITING','WAITING_RESPONSE'))) AS "hasPendingApplication"`,[studentId,semesterId])).rows[0];

export const applicationRound = async (c:PoolClient,roundId:number) => (await c.query(`SELECT w.*,ap."Kind",ap."Status" AS "PeriodStatus",o."AcademicPeriodID" AS "LinkedPeriodID",
 clock_timestamp() AS "DatabaseNow" FROM "RecruitmentWindows" w
 JOIN "AcademicPeriods" ap ON ap."AcademicPeriodID"=w."AcademicPeriodID"
 JOIN "OJTSemesters" o ON o."OJTSemesterID"=w."OJTSemesterID" WHERE w."WindowID"=$1`,[roundId])).rows[0];
