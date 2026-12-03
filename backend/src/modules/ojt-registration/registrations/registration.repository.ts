import type { PoolClient } from 'pg';
import { recruitmentAccessSql } from '../../eligibility/recruitment-roster/recruitment-roster.repository';
import { currentCVSql } from '../../students/cv/cv.repository';

export const registrationSelect = `SELECT r.*,${currentCVSql('r."StudentID"')} AS "CV",(SELECT jsonb_build_object('id',w."WindowID",'name',w."Name",'academicPeriodId',w."AcademicPeriodID",'startsAt',w."StartsAt",'endsAt',w."EndsAt",'status',w."Status") FROM "OJTRegistrationWindows" w WHERE w."WindowID"=r."WindowID") AS "Window",s."StudentCode",s."ProgramID" AS "CurrentProgramID",s."Status" AS "StudentStatus",u."FullName",u."Email",u."Phone",u."Status" AS "AccountStatus",p."CohortID",p."GroupCode",t."ProgramCode",t."ProgramName",i."HandoffID",i."CheckID" AS "HandoffCheckID",h."CreatedAt" AS "HandedOffAt",h."CreatedBy" AS "HandedOffBy" FROM "OJTRegistrations" r JOIN "Students" s ON s."StudentID"=r."StudentID" JOIN "Users" u ON u."UserID"=s."UserID" LEFT JOIN "StudentAcademicPlacements" p ON p."StudentID"=s."StudentID" LEFT JOIN "TrainingPrograms" t ON t."ProgramID"=r."ProgramID" LEFT JOIN LATERAL (SELECT * FROM ojt_history."StudentEligibilityItems" hi WHERE hi."StudentID"=r."StudentID" AND hi."OJTSemesterID"=r."OJTSemesterID" ORDER BY hi."HandoffID" DESC LIMIT 1) i ON true LEFT JOIN ojt_history."EligibilityBatches" h ON h."HandoffID"=i."HandoffID"`;

export const findRegistrationForUpdate = async (client: PoolClient, id: number) =>
  (await client.query(`${registrationSelect} WHERE r."RegistrationID"=$1 FOR UPDATE OF r`, [id])).rows[0];

export const findRegistration = async (client: PoolClient, id: number) =>
  (await client.query(registrationSelect + ' WHERE r."RegistrationID"=$1', [id])).rows[0];

export const coordinatorCanReadRegistration = async (client: PoolClient, studentId: number, semesterId: number) =>
  Boolean((await client.query(`SELECT 1 FROM (${recruitmentAccessSql}) derived_roster WHERE "StudentID"=$1 AND "OJTSemesterID"=$2`, [studentId, semesterId])).rowCount);

export const studentOwnsRegistration = async (client: PoolClient, studentId: number, userId: number) =>
  Boolean((await client.query('SELECT 1 FROM "Students" WHERE "StudentID"=$1 AND "UserID"=$2', [studentId, userId])).rowCount);

export const insertRegistrationEvent = (client: PoolClient, registrationId: number, snapshot: unknown, actorId: number, action: string, reason?: string, key?: string, hash?: string) =>
  client.query(`INSERT INTO "OJTRegistrationEvents" ("RegistrationID","Action","Snapshot","CreatedBy","Reason","IdempotencyKey","RequestHash") VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [registrationId, action, JSON.stringify(snapshot), actorId, reason ?? null, key ?? null, hash ?? null]);

export const findOwnStudentId = async (client: PoolClient, userId: number) =>
  (await client.query<{ StudentID: number }>('SELECT "StudentID" FROM "Students" WHERE "UserID"=$1', [userId])).rows[0]?.StudentID;

export const lockRegistrationStudent = async (client: PoolClient, studentId: number) =>
  (await client.query(`SELECT s.*,u."Status" AS "AccountStatus",to_jsonb(t)->>'Status' AS "ProgramStatus",t."SpecializationID",p."CohortID",p."GroupCode" FROM "Students" s JOIN "Users" u ON u."UserID"=s."UserID" LEFT JOIN "TrainingPrograms" t ON t."ProgramID"=s."ProgramID" LEFT JOIN "StudentAcademicPlacements" p ON p."StudentID"=s."StudentID" WHERE s."StudentID"=$1 FOR UPDATE OF s,u`, [studentId])).rows[0];

export const databaseNow = async (client: PoolClient): Promise<Date> =>
  (await client.query<{ now: Date }>('SELECT clock_timestamp() AS now')).rows[0].now;

export const findRegistrationIdForStudentSemester = async (client: PoolClient, studentId: number, semesterId: number) =>
  (await client.query<{ RegistrationID: number }>('SELECT "RegistrationID" FROM "OJTRegistrations" WHERE "StudentID"=$1 AND "OJTSemesterID"=$2', [studentId, semesterId])).rows[0]?.RegistrationID;

export const registrationHasCoordination = async (client: PoolClient, registrationId: number) =>
  Boolean((await client.query('SELECT 1 FROM "StudentEnterpriseCoordination" WHERE "RegistrationID"=$1', [registrationId])).rowCount);

export const saveSubmittedRegistration = async (client: PoolClient, input: {
  existingId?: number; studentId: number; semesterId: number; windowId: number; programId: number; form: unknown; actorId: number;
}) => input.existingId
  ? (await client.query<{ RegistrationID: number }>(`UPDATE "OJTRegistrations" SET "WindowID"=$2,"ProgramID"=$3,"Application"=$4,"Status"='SUBMITTED',"SubmittedBy"=$5,"RegisteredAt"=now(),"UpdatedAt"=now(),"ReviewCheckID"=NULL,"ReviewedBy"=NULL,"ReviewedAt"=NULL,"ReviewReason"=NULL WHERE "RegistrationID"=$1 RETURNING "RegistrationID"`,
    [input.existingId, input.windowId, input.programId, JSON.stringify(input.form), input.actorId])).rows[0].RegistrationID
  : (await client.query<{ RegistrationID: number }>(`INSERT INTO "OJTRegistrations" ("StudentID","OJTSemesterID","WindowID","ProgramID","Application","Status","SubmittedBy") VALUES ($1,$2,$3,$4,$5,'SUBMITTED',$6) RETURNING "RegistrationID"`,
    [input.studentId, input.semesterId, input.windowId, input.programId, JSON.stringify(input.form), input.actorId])).rows[0].RegistrationID;

export const savePathwaySnapshot = (client: PoolClient, registrationId: number, pathway: unknown) =>
  client.query('UPDATE "OJTRegistrations" SET "PathwaySnapshot"=$2 WHERE "RegistrationID"=$1', [registrationId, JSON.stringify(pathway)]);

export type RegistrationFilters = {
  registrationId?: number; ojtSemesterId?: number; windowId?: number; studentId?: number;
  programId?: number; cohortId?: number; status?: string; groupCode?: string; search?: string;
  roleCode: string; userId: number;
};

const listQuery = (filter: RegistrationFilters) => {
  const args: unknown[] = [], clauses: string[] = [];
  const add = (column: string, value: unknown) => { args.push(value); clauses.push(column + '=$' + args.length); };
  for (const [key, column] of Object.entries({ registrationId: 'r."RegistrationID"', ojtSemesterId: 'r."OJTSemesterID"', windowId: 'r."WindowID"', studentId: 'r."StudentID"', programId: 'r."ProgramID"', cohortId: 'p."CohortID"' }) as Array<[keyof RegistrationFilters, string]>) {
    if (filter[key] !== undefined) add(column, filter[key]);
  }
  if (filter.status !== undefined) add('r."Status"', filter.status);
  if (filter.groupCode !== undefined) add('p."GroupCode"', filter.groupCode);
  if (filter.search !== undefined) { args.push('%' + filter.search + '%'); clauses.push(`(s."StudentCode" ILIKE $${args.length} OR u."FullName" ILIKE $${args.length} OR u."Email" ILIKE $${args.length})`); }
  if (filter.roleCode === 'OJT_COORD') clauses.push(`EXISTS (SELECT 1 FROM (${recruitmentAccessSql}) access WHERE access."StudentID"=r."StudentID" AND access."OJTSemesterID"=r."OJTSemesterID")`);
  else if (filter.roleCode === 'STUDENT') add('s."UserID"', filter.userId);
  return { sql: registrationSelect + (clauses.length ? ' WHERE ' + clauses.join(' AND ') : ''), args };
};

export const countRegistrations = async (client: PoolClient, filter: RegistrationFilters) => {
  const { sql, args } = listQuery(filter);
  return (await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM (${sql}) filtered`, args)).rows[0].n;
};

export const findRegistrations = async (client: PoolClient, filter: RegistrationFilters, limit: number, offset: number) => {
  const { sql, args } = listQuery(filter);
  return (await client.query(`${sql} ORDER BY r."RegistrationID" DESC LIMIT $${args.length + 1} OFFSET $${args.length + 2}`, [...args, limit, offset])).rows;
};

export const findHandoffSnapshot = async (client: PoolClient, studentId: number, semesterId: number) =>
  (await client.query('SELECT "Snapshot" FROM ojt_history."StudentEligibilityItems" WHERE "StudentID"=$1 AND "OJTSemesterID"=$2 ORDER BY "HandoffID" DESC LIMIT 1', [studentId, semesterId])).rows[0]?.Snapshot ?? null;

export const countRegistrationEvents = async (client: PoolClient, id: number) =>
  (await client.query<{ n: number }>('SELECT count(*)::int AS n FROM "OJTRegistrationEvents" WHERE "RegistrationID"=$1', [id])).rows[0].n;

export const findRegistrationEvents = async (client: PoolClient, id: number, limit: number, offset: number) =>
  (await client.query(`SELECT "EventID" AS id,"Action" AS action,"Snapshot" AS snapshot,"CreatedBy" AS "createdBy","CreatedAt" AS "createdAt","Reason" AS reason FROM "OJTRegistrationEvents" WHERE "RegistrationID"=$1 ORDER BY "EventID" DESC LIMIT $2 OFFSET $3`, [id, limit, offset])).rows;

export const countRegistrationCoordinations = async (client: PoolClient, id: number) =>
  (await client.query<{ n: number }>('SELECT count(*)::int AS n FROM "StudentEnterpriseCoordination" WHERE "RegistrationID"=$1', [id])).rows[0].n;

export const findRegistrationCoordinations = async (client: PoolClient, id: number, limit: number, offset: number) =>
  (await client.query('SELECT * FROM "StudentEnterpriseCoordination" WHERE "RegistrationID"=$1 ORDER BY "CoordinationID" DESC LIMIT $2 OFFSET $3', [id, limit, offset])).rows;

export const countRegistrationAssignments = async (client: PoolClient, id: number) =>
  (await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM "InternshipAssignments" a JOIN "StudentEnterpriseCoordination" co ON co."CoordinationID"=a."CoordinationID" WHERE co."RegistrationID"=$1`, [id])).rows[0].n;

export const findRegistrationAssignments = async (client: PoolClient, id: number, limit: number, offset: number) =>
  (await client.query(`SELECT a.* FROM "InternshipAssignments" a JOIN "StudentEnterpriseCoordination" co ON co."CoordinationID"=a."CoordinationID" WHERE co."RegistrationID"=$1 ORDER BY a."AssignmentID" DESC LIMIT $2 OFFSET $3`, [id, limit, offset])).rows;
