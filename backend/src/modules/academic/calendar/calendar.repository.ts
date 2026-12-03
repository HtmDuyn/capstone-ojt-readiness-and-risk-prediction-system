import type { PoolClient } from 'pg';

export const findSemesterPeriodForYear = (client:PoolClient, params:any[]) => client.query('SELECT "AcademicPeriodID" FROM "AcademicPeriods" WHERE "AcademicYearID"=$1 AND "Kind"=\'SEMESTER\' ORDER BY "StartDate","AcademicPeriodID"', params);

export const findPeriodPhases = (client:PoolClient, params:any[]) => client.query(`SELECT "Phase" AS phase,"StartsAt" AS "startsAt","EndsAt" AS "endsAt", "Reason" AS reason,
    "ConfirmedBy" AS "confirmedBy","ConfirmedAt" AS "confirmedAt" FROM "ComboPhaseSchedules" WHERE "AcademicPeriodID"=$1 ORDER BY "Phase"`, params);

export const findOjtPeriodSchedule = (client:PoolClient, params:any[]) => client.query(`SELECT "OJTSemesterID" AS "ojtSemesterId","SendAt" AS "sendAt","AssessmentDeadline" AS "assessmentDeadline", "Scope" AS scope,
    "Enabled" AS enabled,"Version" AS version,"UpdatedBy" AS "updatedBy","UpdatedAt" AS "updatedAt" FROM "OJTAdvisorySchedules" WHERE "AcademicPeriodID"=$1`, params);
