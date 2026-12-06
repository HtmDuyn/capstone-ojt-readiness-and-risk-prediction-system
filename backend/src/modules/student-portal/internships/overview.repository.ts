import { currentProgramSemesterSql } from '../../students/profiles/student-semester.sql';
import type { PoolClient } from 'pg';

export const findStudentProgramSemester = (client:PoolClient, params:any[]) => client.query(`SELECT ${currentProgramSemesterSql('p')} AS stage
    FROM "StudentAcademicPlacements" p WHERE p."StudentID"=$1`, params);

export const findEligibilityCredits = (client:PoolClient, params:any[]) => client.query('SELECT "Credits" FROM "ProgramEligibilityCredits" WHERE "ProgramID"=$1', params);

export const ojtSemesterExistsForOverview = (client:PoolClient, params:any[]) => client.query('SELECT 1 FROM "OJTSemesters" WHERE "OJTSemesterID"=$1', params);

export const findAssignmentSemester = (client:PoolClient, params:any[]) => client.query(`SELECT co."OJTSemesterID" AS id FROM "InternshipAssignments" a
        JOIN "StudentEnterpriseCoordination" co ON co."CoordinationID"=a."CoordinationID"
        WHERE a."AssignmentID"=$1 AND a."StudentID"=$2`, params);

export const findAssessmentDeadline = (client:PoolClient, params:any[]) => client.query('SELECT "ClosesAt" AS "assessmentDeadline","AssessmentAcademicPeriodID" AS "assessmentAcademicPeriodId" FROM "OJTAssessmentWindows" WHERE "OJTSemesterID"=$1', params);
