import { currentProgramSemesterSql,transcriptSemesterSql } from '../../students/profiles/student-semester.sql';
import type { PoolClient } from 'pg';
import { query } from '../../../config/database';
import { academicPeriodStatusSql } from '../calendar/period-status';
import { resources,type AcademicRecord,type Resource } from './academic-resource';

export { resources };

export type { AcademicRecord,Resource };

export const ojtLinkedPeriod = async (c:PoolClient,id:number) => (await c.query('SELECT * FROM "AcademicPeriods" WHERE "AcademicPeriodID"=$1',[id])).rows[0];

export const ojtSemesterByPeriod = async (c:PoolClient,id:number) => (await c.query('SELECT "OJTSemesterID" FROM "OJTSemesters" WHERE "AcademicPeriodID"=$1',[id])).rows[0];

export const createOjtSemesterForPeriod = async (c:PoolClient,id:number) => (await c.query(`INSERT INTO "OJTSemesters" ("AcademicYearID","SemesterCode","Name","AcademicPeriodID","StartDate","EndDate","Status")
 SELECT "AcademicYearID",'OJT-AP-'||"AcademicPeriodID",left("Name",100),"AcademicPeriodID","StartDate","EndDate",'PLANNED'
 FROM "AcademicPeriods" WHERE "AcademicPeriodID"=$1 RETURNING "OJTSemesterID"`,[id])).rows[0];

export async function saveResourceRow(client:PoolClient,resource:Resource,row:AcademicRecord,id?:number) {
 const config=resources[resource],entries=Object.entries(config.fields),values=entries.map(([key])=>row[key]);
 const result=id===undefined
  ?await client.query(`INSERT INTO "${config.table}" (${entries.map(([,column])=>`"${column}"`).join(',')}) VALUES (${values.map((_,i)=>`$${i+1}`).join(',')}) RETURNING *`,values)
  :await client.query(`UPDATE "${config.table}" SET ${entries.map(([,column],i)=>`"${column}"=$${i+1}`).join(',')} WHERE "${config.id}"=$${values.length+1} RETURNING *`,[...values,id]);
 return result.rows[0];
}

export const lockedOjtSemester = async (c:PoolClient,id:number) => (await c.query('SELECT * FROM "OJTSemesters" WHERE "OJTSemesterID"=$1 FOR UPDATE',[id])).rows[0];

export const updateOjtSemester = (c:PoolClient,id:number,start:string,end:string,regStart:string|null,regEnd:string|null,status:string) => c.query('UPDATE "OJTSemesters" SET "StartDate"=$2,"EndDate"=$3,"RegStartDate"=$4,"RegEndDate"=$5,"Status"=$6 WHERE "OJTSemesterID"=$1',[id,start,end,regStart,regEnd,status]);

export const upsertCohortGroup = (c:PoolClient,cohortId:number,groupCode:string,periodId:number) => c.query(`INSERT INTO "CohortGroups" ("CohortID","GroupCode","EntryAcademicPeriodID") VALUES ($1,$2,$3)
 ON CONFLICT ("CohortID","GroupCode") DO UPDATE SET "EntryAcademicPeriodID"=EXCLUDED."EntryAcademicPeriodID"`,[cohortId,groupCode,periodId]);

export const deleteCohortCurriculumPeriods = (c:PoolClient,cohortId:number,groupCode:string) => c.query('DELETE FROM "CohortCurriculumPeriods" WHERE "CohortID"=$1 AND "GroupCode"=$2',[cohortId,groupCode]);

export const insertCohortCurriculumPeriod = (c:PoolClient,cohortId:number,groupCode:string,semester:number,periodId:number) => c.query('INSERT INTO "CohortCurriculumPeriods" ("CohortID","GroupCode","CurriculumSemester","AcademicPeriodID") VALUES ($1,$2,$3,$4)',[cohortId,groupCode,semester,periodId]);

export const lockedStudent = async (c:PoolClient,id:number) => (await c.query('SELECT * FROM "Students" WHERE "StudentID"=$1 FOR UPDATE',[id])).rows[0];

export const lockedPlacement = async (c:PoolClient,id:number) => (await c.query('SELECT * FROM "StudentAcademicPlacements" WHERE "StudentID"=$1 FOR UPDATE',[id])).rows[0];

export const cohortGroup = async (c:PoolClient,cohortId:number,groupCode:string) => (await c.query('SELECT g.*,c."Status" FROM "CohortGroups" g JOIN "Cohorts" c ON c."CohortID"=g."CohortID" WHERE g."CohortID"=$1 AND g."GroupCode"=$2',[cohortId,groupCode])).rows[0];

export const trainingProgramExists = async (c:PoolClient,id:number) => (await c.query('SELECT 1 FROM "TrainingPrograms" WHERE "ProgramID"=$1',[id])).rowCount;

export const setStudentProgram = (c:PoolClient,studentId:number,programId:number) => c.query('UPDATE "Students" SET "ProgramID"=$2 WHERE "StudentID"=$1',[studentId,programId]);

export const upsertPlacement = (c:PoolClient,studentId:number,cohortId:number,groupCode:string,entryId:number,currentId:number,actorId:number) => c.query(`INSERT INTO "StudentAcademicPlacements" ("StudentID","CohortID","GroupCode","EntryAcademicPeriodID","CurrentAcademicPeriodID","UpdatedBy") VALUES ($1,$2,$3,$4,$5,$6)
 ON CONFLICT ("StudentID") DO UPDATE SET "CohortID"=EXCLUDED."CohortID","GroupCode"=EXCLUDED."GroupCode","EntryAcademicPeriodID"=EXCLUDED."EntryAcademicPeriodID","CurrentAcademicPeriodID"=EXCLUDED."CurrentAcademicPeriodID","UpdatedBy"=EXCLUDED."UpdatedBy","UpdatedAt"=now()`,[studentId,cohortId,groupCode,entryId,currentId,actorId]);

export const placementSummary = async (c:PoolClient,studentId:number) => (await c.query(`SELECT p."StudentID" AS "studentId",p."CohortID" AS "cohortId",p."GroupCode" AS "groupCode",
 p."EntryAcademicPeriodID" AS "entryAcademicPeriodId",p."CurrentAcademicPeriodID" AS "currentAcademicPeriodId",${transcriptSemesterSql()} AS "actualSemester",
 ${currentProgramSemesterSql('p')} AS "currentSemester",s."EnrollmentYear" AS "enrollmentYear",s."ProgramID" AS "programId",p."UpdatedAt" AS "updatedAt"
 FROM "StudentAcademicPlacements" p JOIN "Students" s ON s."StudentID"=p."StudentID" WHERE p."StudentID"=$1`,[studentId])).rows[0];

const periodOjt = `, (SELECT jsonb_build_object('id',o."OJTSemesterID",'academicPeriodId',o."AcademicPeriodID",'academicYearId',o."AcademicYearID",'semesterCode',o."SemesterCode",'name',o."Name",'startDate',o."StartDate",'endDate',o."EndDate",'regStartDate',o."RegStartDate",'regEndDate',o."RegEndDate",'status',o."Status") FROM "OJTSemesters" o WHERE o."AcademicPeriodID"=t."AcademicPeriodID") AS ojt`;

export async function findRecordRow(client: PoolClient, resource: Resource, id: number, lock = true) {
  const c = resources[resource];
  const result = await client.query(`SELECT t.* ${resource === 'academic-periods' ? periodOjt : ''} FROM "${c.table}" t WHERE t."${c.id}"=$1${lock ? ' FOR UPDATE OF t' : ''}`, [id]);
  if (!result.rows[0]) return undefined;
  const row = result.rows[0] as AcademicRecord;
  if(resource==='academic-years')row.periods=(await client.query(`SELECT p."AcademicPeriodID" AS id,p."PeriodCode" AS "periodCode",p."Name" AS name,p."Kind" AS kind,
    p."ParentPeriodID" AS "parentPeriodId",to_char(p."StartDate",'YYYY-MM-DD') AS "startDate",to_char(p."EndDate",'YYYY-MM-DD') AS "endDate",p."Status" AS status,o."OJTSemesterID" AS "ojtSemesterId"
    FROM "AcademicPeriods" p LEFT JOIN "OJTSemesters" o ON o."AcademicPeriodID"=p."AcademicPeriodID" WHERE p."AcademicYearID"=$1 ORDER BY p."StartDate",p."AcademicPeriodID"`,[id])).rows;
  if (resource === 'cohorts') row.groups = (await client.query('SELECT g."GroupCode" AS "groupCode",g."EntryAcademicPeriodID" AS "entryAcademicPeriodId",COALESCE((SELECT jsonb_agg(jsonb_build_object(\'semester\',m."CurriculumSemester",\'academicPeriodId\',m."AcademicPeriodID") ORDER BY m."CurriculumSemester") FROM "CohortCurriculumPeriods" m WHERE m."CohortID"=g."CohortID" AND m."GroupCode"=g."GroupCode"),\'[]\'::jsonb) AS "curriculumPeriods" FROM "CohortGroups" g WHERE g."CohortID"=$1 ORDER BY g."GroupCode"', [id])).rows;
  return row;
}

export type AcademicListFilter = {
  search: string | null;
  status: string | null;
  academicYearId?: number;
  academicPeriodId?: number;
  kind?: 'SEMESTER' | 'BLOCK3';
  limit: number;
  offset: number;
  allRecords: boolean;
  forCoordinator: boolean;
};

export async function listRecords(resource: Resource, filter: AcademicListFilter) {
  const c = resources[resource];
  const args: unknown[] = [];
  const conditions: string[] = [];
  const coordinatorPeriods = resource === 'academic-periods' && filter.forCoordinator;
  const status = coordinatorPeriods ? academicPeriodStatusSql('t') : 't."Status"';
  if (coordinatorPeriods) conditions.push(`((${status}) IN ('ACTIVE','CLOSED')
    OR (t."Kind"='SEMESTER' AND t."AcademicPeriodID"=(SELECT upcoming."AcademicPeriodID"
      FROM "AcademicPeriods" upcoming WHERE upcoming."Kind"='SEMESTER'
        AND upcoming."StartDate">(statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
      ORDER BY upcoming."StartDate",upcoming."AcademicPeriodID" LIMIT 1))
    OR EXISTS (
    SELECT 1 FROM "OJTSemesters" term
    JOIN "StudentEnterpriseCoordination" co ON co."OJTSemesterID"=term."OJTSemesterID"
    JOIN "InternshipAssignments" assignment ON assignment."CoordinationID"=co."CoordinationID"
    JOIN "InternshipEvaluations" evaluation ON evaluation."AssignmentID"=assignment."AssignmentID"
    WHERE term."AcademicPeriodID"=t."AcademicPeriodID"
      AND evaluation."Status"='SUBMITTED' AND evaluation."OverallScore" IS NOT NULL))`);
  if (filter.search) { args.push(`%${filter.search}%`); conditions.push(`(t."${c.code}" ILIKE $${args.length}${resource === 'academic-years' ? '' : ` OR t."Name" ILIKE $${args.length}`})`); }
  if (filter.status) { args.push(filter.status); conditions.push(`(${status})=$${args.length}`); }
  if (filter.academicYearId !== undefined) { args.push(filter.academicYearId); conditions.push(`t."AcademicYearID"=$${args.length}`); }
  if (filter.kind !== undefined) { args.push(filter.kind); conditions.push(`t."Kind"=$${args.length}`); }
  if (filter.academicPeriodId !== undefined) { args.push(filter.academicPeriodId); conditions.push(`t."AcademicPeriodID"=$${args.length}`); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  // Use one statement so total and page share the same database snapshot, including an empty page.
  const grouped = resource === 'cohorts' ? `, COALESCE((SELECT jsonb_agg(jsonb_build_object('groupCode',g."GroupCode",'entryAcademicPeriodId',g."EntryAcademicPeriodID",'curriculumPeriods',COALESCE((SELECT jsonb_agg(jsonb_build_object('semester',m."CurriculumSemester",'academicPeriodId',m."AcademicPeriodID") ORDER BY m."CurriculumSemester") FROM "CohortCurriculumPeriods" m WHERE m."CohortID"=g."CohortID" AND m."GroupCode"=g."GroupCode"),'[]'::jsonb)) ORDER BY g."GroupCode") FROM "CohortGroups" g WHERE g."CohortID"=t."CohortID"),'[]'::jsonb) AS groups` : resource === 'academic-periods' ? periodOjt : `,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('id',p."AcademicPeriodID",'periodCode',p."PeriodCode",'name',p."Name",'kind',p."Kind",
      'parentPeriodId',p."ParentPeriodID",'startDate',p."StartDate",'endDate',p."EndDate",'status',p."Status",'ojtSemesterId',o."OJTSemesterID") ORDER BY p."StartDate",p."AcademicPeriodID")
      FROM "AcademicPeriods" p LEFT JOIN "OJTSemesters" o ON o."AcademicPeriodID"=p."AcademicPeriodID" WHERE p."AcademicYearID"=t."AcademicYearID"),'[]'::jsonb) AS periods`;
  const workflow=resource==='academic-periods'&&!filter.forCoordinator?`,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('phase',s."Phase",'startsAt',s."StartsAt",'endsAt',s."EndsAt",'reason',s."Reason",'confirmedBy',s."ConfirmedBy",'confirmedAt',s."ConfirmedAt") ORDER BY s."Phase")
      FROM "ComboPhaseSchedules" s WHERE s."AcademicPeriodID"=t."AcademicPeriodID"),'[]'::jsonb) AS "comboPhaseSchedules",
    (SELECT jsonb_build_object('ojtSemesterId',a."OJTSemesterID",'sendAt',a."SendAt",'assessmentDeadline',a."AssessmentDeadline",'scope',a."Scope",'enabled',a."Enabled",'version',a."Version",'updatedBy',a."UpdatedBy",'updatedAt',a."UpdatedAt")
      FROM "OJTAdvisorySchedules" a WHERE a."AcademicPeriodID"=t."AcademicPeriodID") AS "advisorySchedule"`:'';
  const currentStatus = coordinatorPeriods ? `, ${status} AS "CalendarStatus"` : '';
  const result = await query(`WITH filtered AS (SELECT t.* ${grouped} ${workflow} ${currentStatus} FROM "${c.table}" t ${where}), page AS (
    SELECT * FROM filtered ORDER BY "${c.id}" DESC ${filter.allRecords ? '' : `LIMIT $${args.length+1} OFFSET $${args.length+2}`}
  ) SELECT (SELECT count(*)::int FROM filtered) AS total, COALESCE(jsonb_agg(to_jsonb(page) ORDER BY page."${c.id}" DESC) FILTER (WHERE page."${c.id}" IS NOT NULL),'[]'::jsonb) AS items FROM page`, filter.allRecords ? args : [...args, filter.limit, filter.offset]);
  return { items: result.rows[0].items as AcademicRecord[], total: result.rows[0].total as number };
}
