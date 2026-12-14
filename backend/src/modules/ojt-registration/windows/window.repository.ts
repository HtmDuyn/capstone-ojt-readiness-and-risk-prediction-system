import type { PoolClient } from 'pg';
import { recruitmentAccessSql, recruitmentRosterSql } from '../../eligibility/recruitment-roster/recruitment-roster.repository';

type Row = Record<string, any>;

const windowSelect = `SELECT w.*,CASE WHEN p."AcademicPeriodID" IS NULL THEN NULL ELSE jsonb_build_object('id',p."AcademicPeriodID",'code',p."PeriodCode",'name',p."Name",'kind',p."Kind",'startDate',p."StartDate",'endDate',p."EndDate") END AS period,jsonb_build_object('id',o."OJTSemesterID",'code',o."SemesterCode",'name',o."Name") AS semester,
  target."OJTSemesterID" AS "TargetSemesterID", target."Name" AS "TargetSemesterName"
  FROM "OJTRegistrationWindows" w LEFT JOIN "AcademicPeriods" p ON p."AcademicPeriodID"=w."AcademicPeriodID"
  JOIN "OJTSemesters" o ON o."OJTSemesterID"=w."OJTSemesterID"
  LEFT JOIN "RecruitmentWindows" round ON round."WindowID"=w."RecruitmentRoundID"
  LEFT JOIN "OJTSemesters" target ON target."OJTSemesterID"=COALESCE(round."OfficialOJTSemesterID",w."OfficialOJTSemesterID")`;

export const setOfficialSemester = (c: PoolClient, id: number, officialSemesterId: number) =>
  c.query('UPDATE "OJTRegistrationWindows" SET "OfficialOJTSemesterID"=$2 WHERE "WindowID"=$1',[id,officialSemesterId]);

const scopeTables = {
  programIds: ['TrainingPrograms', 'ProgramID'], cohortIds: ['Cohorts', 'CohortID'],
  majorIds: ['Specializations', 'SpecializationID'], studentIds: ['Students', 'StudentID'],
} as const;

export const countScopeIds = async (client: PoolClient, key: keyof typeof scopeTables, ids: number[]) => {
  const [table, column] = scopeTables[key];
  return (await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM "${table}" WHERE "${column}"=ANY($1::int[])`, [ids])).rows[0].n;
};

export const findOjtSemester = async (client: PoolClient, id: number) =>
  (await client.query('SELECT * FROM "OJTSemesters" WHERE "OJTSemesterID"=$1', [id])).rows[0];

export const findWindowForUpdate = async (client: PoolClient, id: number) =>
  (await client.query(windowSelect + ' WHERE w."WindowID"=$1 FOR UPDATE OF w', [id])).rows[0];

export const countWindows = async (client: PoolClient, semesterId: number | null, status: string | null) =>
  (await client.query<{ n: number }>('SELECT count(*)::int AS n FROM "OJTRegistrationWindows" WHERE ($1::int IS NULL OR "OJTSemesterID"=$1) AND ($2::text IS NULL OR "Status"=$2)', [semesterId, status])).rows[0].n;

export const findWindows = async (client: PoolClient, semesterId: number | null, status: string | null, limit: number, offset: number) =>
  (await client.query(`SELECT * FROM (${windowSelect}) enriched WHERE ($1::int IS NULL OR "OJTSemesterID"=$1) AND ($2::text IS NULL OR "Status"=$2) ORDER BY "WindowID" DESC LIMIT $3 OFFSET $4`, [semesterId, status, limit, offset])).rows;

export const databaseNow = async (client: PoolClient): Promise<Date> =>
  (await client.query<{ now: Date }>('SELECT clock_timestamp() AS now')).rows[0].now;

export const saveWindowRecord = async (client: PoolClient, window: Row, actorId: number, id?: number) => {
  const args = [window.OJTSemesterID, window.Name, JSON.stringify(window.Scope), window.StartsAt, window.EndsAt, window.AcademicPeriodID, window.RequiredRelativeSemester];
  return id
    ? (await client.query(`UPDATE "OJTRegistrationWindows" SET "OJTSemesterID"=$1,"Name"=$2,"Scope"=$3,"StartsAt"=$4,"EndsAt"=$5,"AcademicPeriodID"=$6,"RequiredRelativeSemester"=$7,"UpdatedAt"=now() WHERE "WindowID"=$8 RETURNING *`, [...args, id])).rows[0]
    : (await client.query(`INSERT INTO "OJTRegistrationWindows" ("OJTSemesterID","Name","Scope","StartsAt","EndsAt","AcademicPeriodID","RequiredRelativeSemester","CreatedBy") VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`, [...args, actorId])).rows[0];
};

export const handoffRosterExists = async (client: PoolClient, semesterId: number, scope: Row, officialSemesterId: number | null) => {
  const args: unknown[] = [semesterId,officialSemesterId], filters = [];
  for (const [key, column] of [['studentIds', 's."StudentID"'], ['programIds', 's."ProgramID"'], ['majorIds', 's."SpecializationID"'], ['cohortIds', 'p."CohortID"'], ['groupCodes', 'p."GroupCode"']] as const) if (scope[key]) {
    args.push(scope[key]);
    filters.push((key === 'majorIds' ? 't."SpecializationID"' : column) + '=ANY($' + args.length + '::' + (key === 'groupCodes' ? 'text' : 'int') + '[])');
  }
  return Boolean((await client.query(`SELECT 1 FROM (
    SELECT "StudentID" FROM (${recruitmentAccessSql}) access WHERE "OJTSemesterID"=$1
    UNION
    SELECT "StudentID" FROM (${recruitmentRosterSql}) roster WHERE "OJTSemesterID"=$2
  ) h JOIN "Students" s ON s."StudentID"=h."StudentID" LEFT JOIN "TrainingPrograms" t ON t."ProgramID"=s."ProgramID"
  LEFT JOIN "StudentAcademicPlacements" p ON p."StudentID"=s."StudentID"
  ${filters.length ? 'WHERE '+filters.join(' AND ') : ''} LIMIT 1`, args)).rowCount);
};

export const setWindowStatus = async (client: PoolClient, id: number, action: 'open' | 'close', actorId: number) => {
  const status = action === 'open' ? 'OPEN' : 'CLOSED';
  return (await client.query(`UPDATE "OJTRegistrationWindows" SET "Status"=$2,"${action === 'open' ? 'OpenedBy' : 'ClosedBy'}"=$3,"${action === 'open' ? 'OpenedAt' : 'ClosedAt'}"=now(),"UpdatedAt"=now() WHERE "WindowID"=$1 RETURNING *`, [id, status, actorId])).rows[0];
};
