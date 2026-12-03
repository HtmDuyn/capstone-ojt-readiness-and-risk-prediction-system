import type { PoolClient } from 'pg';
import { calculatedEligibilitySql,latestOjt202PassedSql } from '../../eligibility/official-results/frontend-results.repository';

export async function findCoordinationStudents(client: PoolClient, semesterId: number | null, page: {page:number;limit:number;offset:number}) {
    const semesters = (await client.query(`SELECT "OJTSemesterID" AS id,"Name" AS name,
      CASE WHEN "Status"='OPEN' THEN 'ACTIVE' ELSE "Status" END AS status
      FROM "OJTSemesters" WHERE "Status" IN ('ACTIVE','OPEN','CLOSED')
      ORDER BY "StartDate" DESC NULLS LAST,"OJTSemesterID" DESC`)).rows;
    const from = `FROM "Students" s JOIN "Users" u USING ("UserID")
      LEFT JOIN "TrainingPrograms" program ON program."ProgramID"=s."ProgramID"
      LEFT JOIN "Specializations" major ON major."SpecializationID"=program."SpecializationID"
      LEFT JOIN LATERAL (SELECT ${calculatedEligibilitySql('s')} AS result) eligibility ON true
      JOIN LATERAL (
        SELECT r."OJTSemesterID" FROM "OJTRegistrations" r WHERE r."StudentID"=s."StudentID"
        UNION
        SELECT h."OJTSemesterID" FROM ojt_history."StudentEligibilityItems" h WHERE h."StudentID"=s."StudentID"
        UNION
        SELECT t."OJTSemesterID" FROM "OJTSemesters" t
        WHERE t."Status" IN ('ACTIVE','OPEN') AND eligibility.result->>'status'='ELIGIBLE'
          AND eligibility.result->>'isStale'='false'
          AND NOT ${latestOjt202PassedSql('s')}
          AND s."Status"='ACTIVE' AND u."Status"='ACTIVE'
      ) target_id ON true
      JOIN "OJTSemesters" target ON target."OJTSemesterID"=target_id."OJTSemesterID"
      WHERE s."DeletedAt" IS NULL AND target."Status" IN ('ACTIVE','OPEN','CLOSED')
        AND ($1::int IS NULL OR target."OJTSemesterID"=$1)`;
    const total = (await client.query(`SELECT count(*)::int AS total ${from}`, [semesterId])).rows[0].total;
    const items = (await client.query(`SELECT s."StudentID" AS id,s."StudentCode" AS "studentCode",u."FullName" AS "fullName",
      major."SpecializationName" AS "majorName",
      target."OJTSemesterID" AS "ojtSemesterId",target."Name" AS "semesterName",
      CASE WHEN target."Status"='OPEN' THEN 'ACTIVE' ELSE target."Status" END AS "semesterStatus",
      (s."Status"='ACTIVE' AND u."Status"='ACTIVE') AS "isActive",
      COALESCE(eligibility.result->>'status'='ELIGIBLE' AND eligibility.result->>'isStale'='false'
        AND NOT ${latestOjt202PassedSql('s')},false) AS "isFreshEligible"
      ${from} ORDER BY s."StudentCode",s."StudentID",target."OJTSemesterID"
      LIMIT $2 OFFSET $3`, [semesterId, page.limit, page.offset])).rows;
    return { items, semesters, total, page: page.page, limit: page.limit };
}
