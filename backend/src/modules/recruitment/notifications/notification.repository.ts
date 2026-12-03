import type { PoolClient } from 'pg';
import { query } from '../../../config/database';
import type { NoticeGuard } from '../../../shared/notification.types';
import { recruitmentAccessSql } from '../../eligibility/recruitment-roster/recruitment-roster.repository';

const activeEnterpriseAccounts = `FROM "Users" u JOIN "Roles" r USING("RoleID")
  WHERE u."Status"='ACTIVE' AND r."RoleCode"='ENTERPRISE' AND EXISTS (
    SELECT 1 FROM "EnterpriseUsers" eu JOIN "Enterprises" e USING("EnterpriseID")
    WHERE eu."UserID"=u."UserID" AND e."Status"='ACTIVE' AND e."DeletedAt" IS NULL)`;

export const findEnterpriseNoticeRecipients = (client:PoolClient) => client.query(`SELECT u."UserID",u."Email" ${activeEnterpriseAccounts}`);

export const findStudentNoticeRecipients = (client:PoolClient, params:any[]) => client.query(`SELECT DISTINCT u."UserID",u."Email" FROM "Students" s
    JOIN "Users" u ON u."UserID"=s."UserID"
    LEFT JOIN "StudentAcademicPlacements" p ON p."StudentID"=s."StudentID"
    LEFT JOIN "TrainingPrograms" t ON t."ProgramID"=s."ProgramID"
    WHERE s."Status"='ACTIVE' AND s."DeletedAt" IS NULL AND u."Status"='ACTIVE'
      AND EXISTS(SELECT 1 FROM (${recruitmentAccessSql}) h WHERE h."StudentID"=s."StudentID" AND h."OJTSemesterID"=$1)
      AND ($2::int[] IS NULL OR s."StudentID"=ANY($2))
      AND ($3::int[] IS NULL OR s."ProgramID"=ANY($3))
      AND ($4::int[] IS NULL OR p."CohortID"=ANY($4))
      AND ($5::int[] IS NULL OR t."SpecializationID"=ANY($5))
      AND ($6::text[] IS NULL OR p."GroupCode"=ANY($6))`, params);

export const enterpriseNoticeUserExists = (params:any[]) => query(`SELECT 1 ${activeEnterpriseAccounts} AND u."UserID"=$1`, params);

export const findGuardedWindow = (guard:NoticeGuard, params:any[]) => {
  if(!['RecruitmentWindows','OJTRegistrationWindows'].includes(guard.table))throw new Error('Unknown notice table');
  return query(`SELECT * FROM "${guard.table}" WHERE "WindowID"=$1`,params);
};

export const databaseNoticeTime = (client:PoolClient) => client.query('SELECT clock_timestamp() AS now');

export const findDueRegistrationNotices = (client:PoolClient, params:any[]) => client.query(`SELECT w.* FROM "OJTRegistrationWindows" w
      JOIN "AcademicPeriods" p USING("AcademicPeriodID")
      WHERE w."RecruitmentRoundID" IS NULL AND w."Status"='OPEN' AND w."EndsAt">$1
      AND p."Status" NOT IN ('CLOSED','ARCHIVED')`, params);
