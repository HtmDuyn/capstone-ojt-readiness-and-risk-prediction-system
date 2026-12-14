import type { PoolClient } from 'pg';

export const assessmentDeadline = async (c: PoolClient, semesterId: number) => (await c.query(`SELECT "ClosesAt" AS "assessmentDeadline","AssessmentAcademicPeriodID" AS "assessmentAcademicPeriodId" FROM "OJTAssessmentWindows" WHERE "OJTSemesterID"=$1 AND "Status" IN ('OPEN','CLOSED')`,[semesterId])).rows[0]??null;

export const prerequisiteGroups = async (c: PoolClient, programId: number) => (await c.query(`SELECT g."ProgramCourseID" AS "requirementId",g."GroupCode" AS "groupCode",g."MinimumPassed" AS "minimumPassed",
  COALESCE(jsonb_agg(m."CourseID" ORDER BY m."CourseID") FILTER(WHERE m."CourseID" IS NOT NULL),'[]'::jsonb) AS "courseIds"
  FROM "ProgramPrerequisiteGroups" g LEFT JOIN "ProgramPrerequisiteMembers" m ON m."GroupID"=g."GroupID"
  WHERE g."ProgramID"=$1 GROUP BY g."GroupID" ORDER BY g."GroupID"`,[programId])).rows;

export const coursePrerequisites = async (c: PoolClient, programId: number) => (await c.query('SELECT pc."CourseID" AS "courseId",g."MinimumPassed" AS "minimumPassed",COALESCE(jsonb_agg(m."CourseID") FILTER(WHERE m."CourseID" IS NOT NULL),\'[]\'::jsonb) AS "courseIds" FROM "ProgramPrerequisiteGroups" g JOIN "ProgramCourses" pc ON pc."ProgramCourseID"=g."ProgramCourseID" LEFT JOIN "ProgramPrerequisiteMembers" m ON m."GroupID"=g."GroupID" WHERE g."ProgramID"=$1 GROUP BY pc."CourseID",g."GroupID"',[programId])).rows;

export const notificationPage = async (c: PoolClient, userId: number, unread: boolean | null, limit: number, offset: number) => (await c.query(`WITH counts AS (
  SELECT count(*)::int AS total, count(*) FILTER (WHERE NOT COALESCE("IsRead", false))::int AS unread
  FROM "Notifications" WHERE "UserID"=$1
), items AS (
  SELECT "NotificationID" AS id, "Title" AS title, "Content" AS content, "SentAt" AS "sentAt",
    "IsRead" AS "isRead", "Channel" AS channel, "TemplateID" AS "templateId",
    "RelatedEntityType" AS "relatedEntityType", "RelatedEntityID" AS "relatedEntityId"
  FROM "Notifications" WHERE "UserID"=$1 AND ($2::boolean IS NULL OR COALESCE("IsRead",false)=NOT $2)
  ORDER BY "NotificationID" DESC LIMIT $3 OFFSET $4
)
SELECT CASE WHEN $2 IS NULL THEN total WHEN $2 THEN unread ELSE total-unread END AS total,
  unread AS "unreadCount", (SELECT COALESCE(jsonb_agg(to_jsonb(items) ORDER BY id DESC),'[]') FROM items) AS items
FROM counts`, [userId, unread, limit, offset])).rows[0];

export const setNotificationRead = async (c: PoolClient, id: number, userId: number, isRead: boolean) => (await c.query('UPDATE "Notifications" SET "IsRead"=$3 WHERE "NotificationID"=$1 AND "UserID"=$2 RETURNING "NotificationID" AS id,"Title" AS title,"Content" AS content,"SentAt" AS "sentAt","IsRead" AS "isRead","Channel" AS channel,"TemplateID" AS "templateId","RelatedEntityType" AS "relatedEntityType","RelatedEntityID" AS "relatedEntityId"',[id,userId,isRead])).rows[0];

export const unreadNotifications = async (c: PoolClient, userId: number) => (await c.query('SELECT count(*)::int AS n FROM "Notifications" WHERE "UserID"=$1 AND COALESCE("IsRead",false)=false',[userId])).rows[0].n;

export const currentAssignment = async (c: PoolClient, studentId: number, semesterId: number | null, assignmentId: number | null, activeOnly = false) => (await c.query(`SELECT a."AssignmentID" AS id,a."StudentID" AS "studentId",a."EnterpriseID" AS "enterpriseId",
  e."Name" AS "enterpriseName",a."PositionID" AS "positionId",p."Title" AS title,
  COALESCE(a."OfficialOJTSemesterID",co."OJTSemesterID") AS "ojtSemesterId",
  a."CoordinationID" AS "coordinationId",co."RegistrationID" AS "registrationId",
  jsonb_build_object('id',registration."RegistrationID",'studentId',registration."StudentID",'ojtSemesterId',registration."OJTSemesterID",'windowId',registration."WindowID",'status',registration."Status",'registeredAt',registration."RegisteredAt",'application',registration."Application"-'cvUrl') AS registration,
  a."EnterpriseSupervisorName" AS "enterpriseSupervisorName",a."AcademicSupervisorID" AS "academicSupervisorId",
  CASE WHEN supervisor."UserID" IS NULL THEN NULL ELSE jsonb_build_object('id',supervisor."UserID",'fullName',supervisor."FullName",'email',supervisor."Email",'phone',supervisor."Phone") END AS "academicSupervisor",
  to_char(a."StartDate",'YYYY-MM-DD') AS "startDate",to_char(a."EndDate",'YYYY-MM-DD') AS "endDate",a."Status" AS status
  FROM "InternshipAssignments" a JOIN "InternshipPositions" p ON p."PositionID"=a."PositionID"
  JOIN "Enterprises" e ON e."EnterpriseID"=a."EnterpriseID"
  JOIN "StudentEnterpriseCoordination" co ON co."CoordinationID"=a."CoordinationID"
  JOIN "OJTRegistrations" registration ON registration."RegistrationID"=co."RegistrationID"
  LEFT JOIN "Users" supervisor ON supervisor."UserID"=a."AcademicSupervisorID"
  WHERE a."StudentID"=$1 AND ($3::int IS NOT NULL OR COALESCE(UPPER(a."Status"),'') NOT IN ('CANCELLED','CANCELED'))
  AND ($2::int IS NULL OR COALESCE(a."OfficialOJTSemesterID",co."OJTSemesterID")=$2) AND ($3::int IS NULL OR a."AssignmentID"=$3)
  AND (NOT $4::boolean OR UPPER(a."Status") IN ('ACTIVE','IN_PROGRESS') OR (
    UPPER(a."Status")='ASSIGNED' AND (statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN a."StartDate" AND a."EndDate"
  ))
  ORDER BY a."AssignmentID" DESC LIMIT 1`,
  [studentId,semesterId,assignmentId,activeOnly])).rows[0];
