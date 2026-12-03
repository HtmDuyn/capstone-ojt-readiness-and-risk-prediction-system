import type { PoolClient } from 'pg';
import { latestOjt202PassedSql } from '../../eligibility/official-results/frontend-results.repository';

export const ojtPassed = async (c:PoolClient,studentId:number) => (await c.query(`SELECT ${latestOjt202PassedSql('s')} AS "hasPassedOjt" FROM "Students" s WHERE s."StudentID"=$1`,[studentId])).rows[0];

export const applicationProgress = async (c:PoolClient,studentId:number,semesterId:number) => (await c.query(`SELECT
 EXISTS(SELECT 1 FROM "StudentEnterpriseCoordination" co JOIN "OJTRegistrations" r USING("RegistrationID")
 WHERE r."StudentID"=$1 AND co."OJTSemesterID"=$2 AND co."Decision"='ACCEPTED') AS "hasAcceptedApplication",
 EXISTS(SELECT 1 FROM "InternshipAssignments" a JOIN "StudentEnterpriseCoordination" co USING("CoordinationID")
 WHERE a."StudentID"=$1 AND co."OJTSemesterID"=$2 AND COALESCE(upper(a."Status"),'ASSIGNED') NOT IN ('CANCELLED','CANCELED')) AS "hasAssignment",
 (EXISTS(SELECT 1 FROM "JobApplications" app JOIN "OJTRegistrations" r USING("RegistrationID")
 WHERE r."StudentID"=$1 AND app."OJTSemesterID"=$2 AND app."Status"<>'REJECTED')
 OR EXISTS(SELECT 1 FROM "StudentEnterpriseCoordination" co JOIN "OJTRegistrations" r USING("RegistrationID")
 WHERE r."StudentID"=$1 AND co."OJTSemesterID"=$2 AND COALESCE(co."Decision",'PENDING')<>'REJECTED')) AS "hasPendingApplication"`,[studentId,semesterId])).rows[0];

export const applicationRound = async (c:PoolClient,roundId:number) => (await c.query(`SELECT w.*,ap."Kind",ap."Status" AS "PeriodStatus",o."AcademicPeriodID" AS "LinkedPeriodID",
 clock_timestamp() AS "DatabaseNow" FROM "RecruitmentWindows" w
 JOIN "AcademicPeriods" ap ON ap."AcademicPeriodID"=w."AcademicPeriodID"
 JOIN "OJTSemesters" o ON o."OJTSemesterID"=w."OJTSemesterID" WHERE w."WindowID"=$1`,[roundId])).rows[0];
