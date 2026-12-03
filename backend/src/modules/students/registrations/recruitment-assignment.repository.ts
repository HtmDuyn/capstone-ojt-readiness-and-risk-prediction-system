import type { PoolClient } from 'pg';
import { recruitmentRosterSql } from '../../eligibility/recruitment-roster/recruitment-roster.repository';

export const findStudentRecruitmentAssignment = (c:PoolClient, params:any[]) => c.query(`SELECT roster."OJTSemesterID" AS "ojtSemesterId",term."Name" AS "semesterName",
    roster."RoundID" AS "roundId",round."Name" AS "roundName",round."Status" AS status,
    app."WindowID" AS "registrationWindowId",app."StartsAt" AS "startsAt",app."EndsAt" AS "endsAt"
    FROM (${recruitmentRosterSql}) roster JOIN "RecruitmentWindows" round ON round."WindowID"=roster."RoundID"
    JOIN "OJTSemesters" term ON term."OJTSemesterID"=roster."OJTSemesterID"
    JOIN "OJTRegistrationWindows" app ON app."RecruitmentRoundID"=round."WindowID"
    WHERE roster."StudentID"=$1 AND round."Status"='OPEN' AND round."ResultsFinalizedAt" IS NULL
      AND app."Status"='OPEN' AND app."EndsAt">statement_timestamp()
    ORDER BY app."StartsAt",round."WindowID" LIMIT 1`, params);
