import type { PoolClient } from 'pg';

export const findCourseCatalog = (c:PoolClient, params:any[]) => c.query('SELECT "CourseID" AS "courseId","CourseCode" AS "courseCode","CourseName" AS name FROM "Courses" WHERE "CourseID"=ANY($1::int[])', params);
