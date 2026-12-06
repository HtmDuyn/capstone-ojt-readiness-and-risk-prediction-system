import type { PoolClient } from 'pg';
import { resultSelect } from '../../students/course-results/course-result.repository';
import { latestOjt202PassedSql } from '../official-results/frontend-results.repository';

export const hasPassedOjt202 = async (c:PoolClient,id:number) =>
  (await c.query(`SELECT ${latestOjt202PassedSql('s')} AS passed FROM "Students" s WHERE s."StudentID"=$1 FOR UPDATE OF s`,[id])).rows[0]?.passed === true;

export const semester = async (c:PoolClient,id:number) => (await c.query('SELECT * FROM "OJTSemesters" WHERE "OJTSemesterID"=$1',[id])).rows[0];

export const activeRule = async (c:PoolClient,programId:number|null,semesterId:number) => (await c.query(`SELECT r.* FROM "OJTActiveRuleSets" a JOIN "OJTRuleSets" r ON r."RuleSetID"=a."RuleSetID" WHERE a."ProgramID"=$1 AND a."ScopeSemesterID" IN (0,$2) ORDER BY a."ScopeSemesterID" DESC LIMIT 1`,[programId,semesterId])).rows[0]??null;

export const snapshotStudent = async (c:PoolClient,id:number,lock:boolean) => (await c.query(`SELECT s."StudentID",s."ProgramID",s."Status",u."Status" AS "AccountStatus" FROM "Students" s JOIN "Users" u ON u."UserID"=s."UserID" WHERE s."StudentID"=$1${lock?' FOR UPDATE OF s,u':''}`,[id])).rows[0];

export const programEligibilityCredits = async (c:PoolClient,programId:number|null) => (await c.query('SELECT "Credits" FROM "ProgramEligibilityCredits" WHERE "ProgramID"=$1',[programId])).rows[0]?.Credits;

export const studentAttempts = async (c:PoolClient,id:number) => (await c.query(`${resultSelect} WHERE r."StudentID"=$1 ORDER BY r."ResultID"`,[id])).rows;

export const courseEquivalences = async (c:PoolClient,programId:number) => (await c.query('SELECT "SourceCourseID","TargetCourseID" FROM "ProgramCourseEquivalences" WHERE "ProgramID"=$1 ORDER BY "SourceCourseID"',[programId])).rows;

export const studentPlacement = async (c:PoolClient,id:number) => (await c.query('SELECT * FROM "StudentAcademicPlacements" WHERE "StudentID"=$1',[id])).rows[0]??null;

export const studentSelections = async (c:PoolClient,id:number) => (await c.query(`SELECT sc.*,COALESCE((SELECT jsonb_agg(choice."ComboCourseID" ORDER BY choice."ComboCourseID") FROM "StudentComboCourseSelections" choice WHERE choice."SelectionID"=sc."SelectionID"),'[]'::jsonb) AS choices FROM "StudentComboSelections" sc WHERE sc."StudentID"=$1 ORDER BY sc."SelectionID"`,[id])).rows;

export const createCheck = async (c:PoolClient,params:unknown[]) => (await c.query(`INSERT INTO "EligibilityChecks" ("StudentID","OJTSemesterID","RuleSetID","RunID","ComboEventID","Source","Status","SourceHash","InputSnapshot","Result","CheckedBy") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING "CheckID","CheckedAt"`,params)).rows[0];

export const upsertStudentEligibility = (c:PoolClient,params:unknown[]) => c.query(`INSERT INTO "StudentOJTEligibility" ("StudentID","OJTSemesterID","Status","CheckedDate","CheckedBy","MissingCredits","MissingCoursesNote","Details") VALUES ($1,$2,$3,now(),$4,$5,$6,$7) ON CONFLICT ("StudentID","OJTSemesterID") DO UPDATE SET "Status"=EXCLUDED."Status","CheckedDate"=now(),"CheckedBy"=EXCLUDED."CheckedBy","MissingCredits"=EXCLUDED."MissingCredits","MissingCoursesNote"=EXCLUDED."MissingCoursesNote","Details"=EXCLUDED."Details"`,params);

const checkSelect=`SELECT e.*,f."ConfirmedBy",f."ConfirmedAt",f."Reason",f."AssessmentSnapshot" FROM "EligibilityChecks" e LEFT JOIN "EligibilityConfirmations" f ON f."CheckID"=e."CheckID"`;

export const studentExists = async (c:PoolClient,id:number) => (await c.query('SELECT 1 FROM "Students" WHERE "StudentID"=$1',[id])).rowCount;

export const historyCount = async (c:PoolClient,id:number,sid:number|null) => (await c.query(`SELECT count(*)::int AS n FROM "EligibilityChecks" e WHERE e."StudentID"=$1 AND ($2::int IS NULL OR e."OJTSemesterID"=$2)`,[id,sid])).rows[0].n;

export const historyPage = async (c:PoolClient,id:number,sid:number|null,limit:number,offset:number) => (await c.query(`${checkSelect} WHERE e."StudentID"=$1 AND ($2::int IS NULL OR e."OJTSemesterID"=$2) ORDER BY e."CheckID" DESC LIMIT $3 OFFSET $4`,[id,sid,limit,offset])).rows;

export const assessmentRevision = async (c:PoolClient,semesterId:number) => (await c.query('SELECT "Revision" FROM "OJTAssessmentWindows" WHERE "OJTSemesterID"=$1',[semesterId])).rows[0];

export const studentSemesters = async (c:PoolClient,id:number,selected:number|null) => (await c.query(`SELECT term.* FROM "Students" student LEFT JOIN "OJTSemesters" term ON ($2::int IS NULL OR term."OJTSemesterID"=$2)
 WHERE student."StudentID"=$1 AND student."DeletedAt" IS NULL ORDER BY term."OJTSemesterID" DESC`,[id,selected])).rows;

export const latestAndOfficialChecks = async (c:PoolClient,id:number,sid:number) => (await c.query(`SELECT latest.*,false AS official FROM (
 ${checkSelect} WHERE e."StudentID"=$1 AND e."OJTSemesterID"=$2 ORDER BY e."CheckID" DESC LIMIT 1) latest
 UNION ALL SELECT confirmed.*,true AS official FROM (
 ${checkSelect} WHERE e."StudentID"=$1 AND e."OJTSemesterID"=$2 AND f."CheckID" IS NOT NULL ORDER BY f."ConfirmedAt" DESC,e."CheckID" DESC LIMIT 1) confirmed`,[id,sid])).rows;

export const checkById = async (c:PoolClient,id:number) => (await c.query(`${checkSelect} WHERE e."CheckID"=$1`,[id])).rows[0];

export const newerOfficialCheck = async (c:PoolClient,studentId:number,semesterId:number,checkId:number) => (await c.query(`SELECT 1 FROM "EligibilityChecks" e JOIN "EligibilityConfirmations" f ON f."CheckID"=e."CheckID" WHERE e."StudentID"=$1 AND e."OJTSemesterID"=$2 AND e."CheckID">$3`,[studentId,semesterId,checkId])).rowCount;

export const confirmCheck = (c:PoolClient,id:number,actorId:number,reason:string,assessment:unknown) => c.query('INSERT INTO "EligibilityConfirmations" ("CheckID","ConfirmedBy","Reason","AssessmentSnapshot") VALUES ($1,$2,$3,$4)',[id,actorId,reason,JSON.stringify(assessment)]);

export const officialCheck = async (c:PoolClient,studentId:number,semesterId:number) => (await c.query(`${checkSelect} WHERE e."StudentID"=$1 AND e."OJTSemesterID"=$2 AND f."CheckID" IS NOT NULL ORDER BY f."ConfirmedAt" DESC,e."CheckID" DESC LIMIT 1`,[studentId,semesterId])).rows[0];
