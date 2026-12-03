import type { PoolClient } from 'pg';
import { calculatedEligibilitySql,latestOjt202PassedSql } from '../eligibility/official-results/frontend-results.repository';
import { recruitmentRosterSql } from '../eligibility/recruitment-roster/recruitment-roster.repository';

export const findOpenRecruitmentRound = (client:PoolClient, params:any[]) => client.query(`SELECT w."WindowID"
    FROM "RecruitmentWindows" w JOIN "OJTSemesters" term USING ("OJTSemesterID")
    WHERE w."OJTSemesterID"=$1 AND term."Status" NOT IN ('CLOSED','ARCHIVED')
      AND w."Status"='OPEN' AND w."ResultsFinalizedAt" IS NULL
      AND COALESCE(w."ApplicationStartsAt",w."StartsAt")<=clock_timestamp()
      AND w."EndsAt">clock_timestamp()
      AND COALESCE(w."ApplicationEndsAt",w."EndsAt")>clock_timestamp()
    ORDER BY COALESCE(w."ApplicationStartsAt",w."StartsAt"),w."WindowID" LIMIT 1`, params);

export const studentPassedOjt202 = (client:PoolClient, params:any[]) => client.query(`SELECT ${latestOjt202PassedSql('s')} AS passed
    FROM "Students" s WHERE s."StudentID"=$1 AND s."DeletedAt" IS NULL`, params);

export const findDirectEligibility = (client:PoolClient, params:any[]) => client.query(`SELECT ${calculatedEligibilitySql('s')} AS result, roster."BatchID", roster."RoundID"
    FROM (${recruitmentRosterSql}) roster JOIN "Students" s USING ("StudentID")
    WHERE roster."StudentID"=$1 AND roster."OJTSemesterID"=$2`, params);

export const findCalculatedEligibility = (client:PoolClient, params:any[]) => client.query(`SELECT ${calculatedEligibilitySql('s')} AS result
    FROM "Students" s JOIN "Users" u ON u."UserID"=s."UserID"
    WHERE s."StudentID"=$1 AND s."DeletedAt" IS NULL
      AND s."Status"='ACTIVE' AND u."Status"='ACTIVE'`, params);

export const findEligibilityHandoff = (client:PoolClient, params:any[]) => client.query(`SELECT i."HandoffID",i."CheckID",i."CalculatedBatchID",i."Snapshot",h."CreatedAt"
    FROM ojt_history."StudentEligibilityItems" i JOIN ojt_history."EligibilityBatches" h ON h."HandoffID"=i."HandoffID"
    WHERE i."StudentID"=$1 AND i."OJTSemesterID"=$2 ORDER BY i."HandoffID" DESC LIMIT 1`, params);

export const findCurrentEligibility = (client:PoolClient, params:any[]) => client.query(`SELECT ${calculatedEligibilitySql()} AS result FROM "Students" s
      WHERE s."StudentID"=$1 AND s."DeletedAt" IS NULL`, params);
