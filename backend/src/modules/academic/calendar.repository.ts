import type { PoolClient } from 'pg';

export const findSemesterPeriodForYear = (client:PoolClient, params:any[]) => client.query('SELECT "AcademicPeriodID" FROM "AcademicPeriods" WHERE "AcademicYearID"=$1 AND "Kind"=\'SEMESTER\' ORDER BY "StartDate","AcademicPeriodID"', params);
