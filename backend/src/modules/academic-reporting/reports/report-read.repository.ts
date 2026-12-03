import type { PoolClient } from 'pg';

// Cache SELECT results within one read-only transaction; isolate mutable rows.
export function cachedReportReader(client:PoolClient):PoolClient {
 const reads=new Map<string,Promise<any>>();
 const reader=Object.create(client) as PoolClient;
 reader.query=(async(sql:string,params:unknown[]=[])=>{
  if(!/^\s*SELECT\b/i.test(sql))throw new Error('Report cache accepts SELECT queries only.');
  const key=JSON.stringify([sql,params]);
  let pending=reads.get(key);
  if(!pending){pending=client.query(sql,params);reads.set(key,pending);}
  const result=await pending;
  return {...result,rows:structuredClone(result.rows)};
 }) as PoolClient['query'];
 return reader;
}

export const reportSemesters = async (client:PoolClient,id:number|null) => (await client.query(`SELECT o."OJTSemesterID" AS "ojtSemesterId",
 COALESCE(w."BlockPeriodID",ad."AcademicPeriodID",rw."AcademicPeriodID",o."AcademicPeriodID") AS "academicPeriodId",
 COALESCE(w."ClosesAt",ad."AssessmentDeadline") AS "assessmentDeadline"
 FROM "OJTSemesters" o LEFT JOIN "OJTAssessmentWindows" w ON w."OJTSemesterID"=o."OJTSemesterID"
 LEFT JOIN LATERAL (SELECT * FROM "OJTAdvisorySchedules" s WHERE s."OJTSemesterID"=o."OJTSemesterID"
 ORDER BY s."SendAt" DESC,s."AcademicPeriodID" DESC LIMIT 1) ad ON true
 LEFT JOIN LATERAL (SELECT * FROM "OJTRegistrationWindows" r WHERE r."OJTSemesterID"=o."OJTSemesterID"
 ORDER BY r."WindowID" DESC LIMIT 1) rw ON true
 WHERE ($1::int IS NULL OR o."OJTSemesterID"=$1) ORDER BY o."OJTSemesterID" DESC`,[id])).rows;

export const courseExistsForReport = (client:PoolClient, params:any[]) => client.query('SELECT 1 FROM "Courses" WHERE "CourseID"=$1', params);
