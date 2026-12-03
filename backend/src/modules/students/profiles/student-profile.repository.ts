import type { PoolClient } from 'pg';
import { officialEvaluationRelation } from '../../ojt-results/results/official-evaluation';
import { resultSelect } from '../course-results/course-result.repository';
import { studentSelect } from './student.repository';

export const profile = async (c:PoolClient,id:number,onlyCourseResults:boolean) => (await c.query(onlyCourseResults
 ?'SELECT s."StudentID" AS id,s."UserID" AS "userId" FROM "Students" s WHERE s."StudentID"=$1 AND s."DeletedAt" IS NULL'
 :studentSelect+' WHERE s."StudentID"=$1 AND s."DeletedAt" IS NULL',[id])).rows[0];

export const semesterExists = async (c:PoolClient,id:number) => (await c.query('SELECT 1 FROM "OJTSemesters" WHERE "OJTSemesterID"=$1',[id])).rowCount;

export type ResultFilters={courseId?:number;academicPeriodId?:number;courseStatus?:string};

function resultWhere(studentId:number,filters:ResultFilters){const args:unknown[]=[studentId],conditions=['r."StudentID"=$1'];
 for(const [key,column]of [['courseId','CourseID'],['academicPeriodId','AcademicPeriodID'],['courseStatus','Status']] as const){const value=filters[key];if(value!==undefined){args.push(value);conditions.push(`r."${column}"=$${args.length}`);}}
 return {args,where:conditions.join(' AND ')};}

export const courseResultCount = async (c:PoolClient,id:number,filters:ResultFilters) => {const {args,where}=resultWhere(id,filters);return (await c.query('SELECT count(*)::int n FROM "StudentCourseResults" r WHERE '+where,args)).rows[0].n;};

export const courseResultPage = async (c:PoolClient,id:number,filters:ResultFilters,limit:number,offset:number) => {const {args,where}=resultWhere(id,filters);return (await c.query(resultSelect+' WHERE '+where+' ORDER BY "periodStartDate" DESC NULLS LAST,"attemptNumber" DESC,id DESC LIMIT $'+(args.length+1)+' OFFSET $'+(args.length+2),[...args,limit,offset])).rows;};

export const comboSelections = async (c:PoolClient,id:number,programId:number) => (await c.query(`SELECT sc."SelectionID" AS id,sc."ProgramComboID" AS "comboId",sc."SelectionPurpose" AS purpose,
 b."ComboCode" AS code,b."ComboName" AS name,sc."ConfirmedAt" AS "confirmedAt",
 COALESCE((SELECT jsonb_agg(jsonb_build_object('id',cc."CourseID",'code',co."CourseCode",'name',cc."CourseName",'credits',cc."Credits") ORDER BY cc."ComboCourseID")
 FROM "StudentComboCourseSelections" picked JOIN "ComboCourses" cc ON cc."ComboCourseID"=picked."ComboCourseID" JOIN "Courses" co ON co."CourseID"=cc."CourseID" WHERE picked."SelectionID"=sc."SelectionID"),'[]'::jsonb) AS courses
 FROM "StudentComboSelections" sc JOIN "ProgramCombos" b ON b."ProgramComboID"=sc."ProgramComboID"
 WHERE sc."StudentID"=$1 AND sc."ProgramID"=$2 AND sc."ConfirmedAt" IS NOT NULL ORDER BY sc."SelectionID"`,[id,programId])).rows;

export const registrationCount = async (c:PoolClient,id:number,semesterId:number|null) => (await c.query('SELECT count(*)::int AS n FROM "OJTRegistrations" WHERE "StudentID"=$1 AND ($2::int IS NULL OR "OJTSemesterID"=$2)',[id,semesterId])).rows[0].n;

export const registrationPage = async (c:PoolClient,id:number,semesterId:number|null,limit:number,offset:number,studentView:boolean) => (await c.query(`SELECT r."RegistrationID" AS id,r."OJTSemesterID" AS "ojtSemesterId",r."WindowID" AS "windowId",r."Status" AS status,r."Application" AS application,r."RegisteredAt" AS "registeredAt",
 jsonb_build_object('id',term."OJTSemesterID",'code',term."SemesterCode",'name',term."Name",'academicPeriodId',term."AcademicPeriodID") AS semester,
 CASE WHEN co."CoordinationID" IS NULL THEN NULL ELSE jsonb_build_object('id',co."CoordinationID",'decision',co."Decision",'rejectReason',co."RejectReason",'introducedAt',co."CoordinatedAt",'companyId',e."EnterpriseID",'companyName',e."Name",'positionId',pos."PositionID",'positionTitle',pos."Title",'company',jsonb_build_object('id',e."EnterpriseID",'name',e."Name",'address',e."Address",'contactPersonName',e."ContactPersonName",'contactPhone',e."ContactPhone",'contactEmail',e."ContactEmail"),'position',jsonb_build_object('id',pos."PositionID",'code',pos."RecruitmentCode",'title',pos."Title",'description',pos."Description",'requiredSkills',pos."RequiredSkills",'preferredSkills',pos."PreferredSkills",'suitableMajors',pos."SuitableMajors",'otherRequirements',pos."OtherRequirements",'location',pos."Location",'workMode',pos."WorkMode")) END AS coordination,
 CASE WHEN a."AssignmentID" IS NULL THEN NULL ELSE jsonb_build_object('id',a."AssignmentID",'status',a."Status",'startDate',a."StartDate",'endDate',a."EndDate",'supervisor',a."EnterpriseSupervisorName",'academicSupervisor',CASE WHEN school."UserID" IS NULL THEN NULL ELSE jsonb_build_object('id',school."UserID",'fullName',school."FullName",'email',school."Email",'phone',school."Phone") END) END AS assignment,
 CASE WHEN ev."EvaluationID" IS NULL THEN NULL ELSE jsonb_build_object('id',ev."EvaluationID",'overallScore',ev."OverallScore",'completionScore',ev."CompletionScore",'attitudeScore',ev."AttitudeScore",'skillScore',ev."SkillScore",'comments',ev."Comments",'status',ev."Status",'templateId',ev."TemplateID",'scoreDetails',ev."ScoreDetails",'evaluatedAt',ev."EvaluatedAt") END AS evaluation,
 CASE WHEN outcome."ResultID" IS NULL THEN NULL ELSE jsonb_build_object('id',outcome."ResultID",'status',outcome."Status",'officialScore',outcome."OfficialScore",'outcome',outcome."Outcome",'publishedAt',outcome."PublishedAt") END AS result
 FROM "OJTRegistrations" r JOIN "OJTSemesters" term ON term."OJTSemesterID"=r."OJTSemesterID"
 LEFT JOIN LATERAL (SELECT * FROM "StudentEnterpriseCoordination" latest WHERE latest."RegistrationID"=r."RegistrationID" ORDER BY latest."CoordinationID" DESC LIMIT 1) co ON true
 LEFT JOIN "Enterprises" e ON e."EnterpriseID"=co."EnterpriseID" LEFT JOIN "InternshipPositions" pos ON pos."PositionID"=co."PositionID"
 LEFT JOIN "InternshipAssignments" a ON a."CoordinationID"=co."CoordinationID" LEFT JOIN "InternshipEvaluations" ev ON ev."AssignmentID"=a."AssignmentID" AND ev."Status"='SUBMITTED'
 AND (${studentView?'EXISTS (SELECT 1 FROM "Notifications" published WHERE published."UserID"=(SELECT owner."UserID" FROM "Students" owner WHERE owner."StudentID"=r."StudentID") AND published."RelatedEntityType"=\'OJT_RESULT_PUBLISHED\' AND published."RelatedEntityID"=ev."EvaluationID")':'true'})
 LEFT JOIN ${officialEvaluationRelation} outcome ON outcome."AssignmentID"=a."AssignmentID" LEFT JOIN "Users" school ON school."UserID"=a."AcademicSupervisorID"
 WHERE r."StudentID"=$1 AND ($2::int IS NULL OR r."OJTSemesterID"=$2) ORDER BY r."RegistrationID" DESC LIMIT $3 OFFSET $4`,[id,semesterId,limit,offset])).rows;

export const latestRegistrationSemester = async (c:PoolClient,id:number) => (await c.query('SELECT "OJTSemesterID" FROM "OJTRegistrations" WHERE "StudentID"=$1 ORDER BY "RegistrationID" DESC LIMIT 1',[id])).rows[0]?.OJTSemesterID;

export const defaultSemester = async (c:PoolClient,id:number) => (await c.query('SELECT "OJTSemesterID" FROM "OJTSemesters" WHERE "AcademicPeriodID"="DefaultOJTAcademicPeriod"($1) LIMIT 1',[id])).rows[0]?.OJTSemesterID;

export const comboHistoryPage = async (c:PoolClient,id:number,limit:number,offset:number) => (await c.query(`SELECT e."EventID" AS id,e."WindowID" AS "windowId",e."ProgramComboID" AS "comboId",e."CourseIDs" AS "courseIds",
 w."AcademicPeriodID" AS "academicPeriodId",w."OJTSemesterID" AS "ojtSemesterId",w."Name" AS "windowName",w."Phase" AS phase,w."InitialWindowID" AS "initialWindowId",
 e."EventType" AS type,e."ChoiceSnapshot" AS choice,e."PreviousSnapshot" AS previous,e."Reason" AS reason,e."CreatedBy" AS "createdBy",e."CreatedAt" AS "createdAt",e."SourceEventID" AS "sourceEventId",
 r."Progress" AS progress,r."Eligibility" AS eligibility FROM "StudentComboSelectionEvents" e
 JOIN "ComboRegistrationWindows" w ON w."WindowID"=e."WindowID" LEFT JOIN "StudentAcademicRecalculations" r ON r."EventID"=e."EventID"
 WHERE e."StudentID"=$1 ORDER BY e."EventID" DESC LIMIT $2 OFFSET $3`,[id,limit,offset])).rows;

export const comboHistoryCount = async (c:PoolClient,id:number) => (await c.query('SELECT count(*)::int n FROM "StudentComboSelectionEvents" WHERE "StudentID"=$1',[id])).rows[0].n;
