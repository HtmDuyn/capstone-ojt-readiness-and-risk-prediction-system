import type { PoolClient } from 'pg';

export const findEligibilityCredits = (client:PoolClient, params:any[]) => client.query('SELECT "Credits" FROM "ProgramEligibilityCredits" WHERE "ProgramID"=$1', params);

export const ojtSemesterExistsForOverview = (client:PoolClient, params:any[]) => client.query('SELECT 1 FROM "OJTSemesters" WHERE "OJTSemesterID"=$1', params);

export const findAssignmentSemester = (client:PoolClient, params:any[]) => client.query(`SELECT COALESCE(a."OfficialOJTSemesterID",co."OJTSemesterID") AS id FROM "InternshipAssignments" a
        JOIN "StudentEnterpriseCoordination" co ON co."CoordinationID"=a."CoordinationID"
        WHERE a."AssignmentID"=$1 AND a."StudentID"=$2`, params);

export const findAssignmentSemesters = (client: PoolClient, studentId: number) =>
  client.query<{ id: number; name: string }>(`
    SELECT term."OJTSemesterID" AS id, term."Name" AS name
    FROM "OJTSemesters" term
    WHERE EXISTS (
      SELECT 1 FROM "InternshipAssignments" a
      JOIN "StudentEnterpriseCoordination" co USING ("CoordinationID")
      WHERE a."StudentID"=$1 AND COALESCE(UPPER(a."Status"),'') NOT IN ('CANCELLED','CANCELED')
        AND COALESCE(a."OfficialOJTSemesterID",co."OJTSemesterID")=term."OJTSemesterID"
    )
    ORDER BY term."StartDate" DESC, term."OJTSemesterID" DESC`, [studentId]);

export const findAssessmentDeadline = (client:PoolClient, params:any[]) => client.query('SELECT "ClosesAt" AS "assessmentDeadline","AssessmentAcademicPeriodID" AS "assessmentAcademicPeriodId" FROM "OJTAssessmentWindows" WHERE "OJTSemesterID"=$1', params);
