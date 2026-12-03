import type { PoolClient } from 'pg';

export const findCourseRequirements = (c:PoolClient, params:any[]) => c.query(`SELECT g."ProgramCourseID" AS "requirementId",g."MinimumPassed" AS "minimumPassed",
    COALESCE(jsonb_agg(m."CourseID") FILTER(WHERE m."CourseID" IS NOT NULL),'[]'::jsonb) AS "courseIds"
    FROM "ProgramPrerequisiteGroups" g LEFT JOIN "ProgramPrerequisiteMembers" m ON m."GroupID"=g."GroupID"
    WHERE g."ProgramID"=$1 GROUP BY g."GroupID"`, params);

export const findCourseCatalog = (c:PoolClient, params:any[]) => c.query('SELECT "CourseID" AS "courseId","CourseCode" AS "courseCode","CourseName" AS name FROM "Courses" WHERE "CourseID"=ANY($1::int[])', params);
