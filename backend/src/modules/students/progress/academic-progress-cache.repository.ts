import type { PoolClient } from 'pg';
import { pool } from '../../../config/database';
import { transaction } from '../../../database/transaction';

export type SummaryRow = {
 studentId:number;revision:string|null;fresh:boolean|null;gpa:string|null;gpaScale:number|null;
 gpaCredits:string|null;earnedCredits:string|null;totalCredits:string|null;ojtEligibleCredits:string|null;computedAt:Date|null;
};

const summarySql = `SELECT s."StudentID" AS "studentId",cache.xmin::text AS revision,
 (cache."IsDirty"=false AND cache."ProgramID" IS NOT DISTINCT FROM s."ProgramID" AND cache."ComputedAt" IS NOT NULL) AS fresh,
 cache."Gpa" AS gpa,cache."GpaScale" AS "gpaScale",cache."GpaCredits" AS "gpaCredits",cache."EarnedCredits" AS "earnedCredits",
 cache."TotalCredits" AS "totalCredits",cache."OjtEligibleCredits" AS "ojtEligibleCredits",cache."ComputedAt" AS "computedAt"
 FROM "Students" s LEFT JOIN "StudentAcademicProgressCache" cache USING ("StudentID") WHERE s."StudentID"=ANY($1::int[])`;

export function cacheAvailable(){return Boolean(pool);}

export async function cacheRows(ids:number[]){const db=pool;if(!db)throw new Error('DATABASE_UNAVAILABLE');return (await db!.query<SummaryRow>(summarySql,[ids])).rows;}

export async function readCacheSnapshot<T>(studentId:number,compute:(c:PoolClient)=>Promise<T>) {
 return transaction(async c => {
  const saved=(await c.query<SummaryRow>(summarySql,[[studentId]])).rows[0];
  const computed=saved&&!saved.fresh?await compute(c):undefined;
  return {saved,computed};
 }, undefined, { isolation: 'REPEATABLE READ', readOnly: true, statementTimeoutMs: 15000 });
}

export type CacheValues={programId:number|null;gpa:number|null;gpaScale:number|null;gpaCredits:number|null;earnedCredits:number|null;totalCredits:number|null;ojtEligibleCredits:number|null;issues:unknown;computedAt:string};

export async function publishCacheSnapshot(saved:SummaryRow,values:CacheValues){
 return transaction(async c => {
  let published;
  if(saved.revision!==null){published=await c.query(`WITH target AS (SELECT "StudentID" FROM "StudentAcademicProgressCache"
   WHERE "StudentID"=$1 AND xmin::text=$2 FOR UPDATE SKIP LOCKED)
   UPDATE "StudentAcademicProgressCache" cache SET "ProgramID"=$3,"Gpa"=$4,"GpaScale"=$5,"GpaCredits"=$6,
   "EarnedCredits"=$7,"TotalCredits"=$8,"OjtEligibleCredits"=$9,"Issues"=$10::jsonb,"IsDirty"=false,
   "ComputedAt"=$11,"UpdatedAt"=clock_timestamp() FROM target WHERE cache."StudentID"=target."StudentID"`,
   [saved.studentId,saved.revision,values.programId,values.gpa,values.gpaScale,values.gpaCredits,values.earnedCredits,values.totalCredits,values.ojtEligibleCredits,JSON.stringify(values.issues),values.computedAt]);}
  else{published=await c.query(`INSERT INTO "StudentAcademicProgressCache"
   ("StudentID","ProgramID","Gpa","GpaScale","GpaCredits","EarnedCredits","TotalCredits","OjtEligibleCredits","Issues","IsDirty","ComputedAt","UpdatedAt")
   VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,false,$10,clock_timestamp()) ON CONFLICT ("StudentID") DO NOTHING`,
   [saved.studentId,values.programId,values.gpa,values.gpaScale,values.gpaCredits,values.earnedCredits,values.totalCredits,values.ojtEligibleCredits,JSON.stringify(values.issues),values.computedAt]);}
  return !!published.rowCount;
 }, undefined, { statementTimeoutMs: 5000 });
}
