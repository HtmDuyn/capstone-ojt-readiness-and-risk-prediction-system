import type { PoolClient } from 'pg';
import { roundGradingCriteriaSelection } from '../../academic/grading-criteria/grading-criteria.repository';
import { templateField } from '../../ojt-catalog/context-fields';
import { officialEvaluationRelation } from '../../ojt-results/results/official-evaluation';
import { gradingCloseSql } from '../../ojt-results/grading/grading-deadline.sql';
import { academicPeriodStatusSql } from '../../academic/calendar/period-status';
import { enterpriseSemesterStatusSql,enterpriseWorkPeriodStatusSql,visibleEnterpriseSemester } from '../candidates/enterprise-periods';
import type { Page } from '../candidates/enterprise.repository';
import { applicationDetails,position,student } from '../candidates/enterprise.repository';

export type InternshipFilters = {
 studentId?:number; internshipId?:number; ojtSemesterId?:number; positionId?:number;
 status?:'ASSIGNED'|'ACTIVE'|'IN_PROGRESS'|'COMPLETED'|'CANCELLED'|'CANCELED'|'FAILED'; search?:string;
};

export async function gradingPeriods(c: PoolClient, companyId: number) {
  const status = academicPeriodStatusSql('period');
  const { rows } = await c.query(`
    SELECT term."OJTSemesterID" AS id,period."PeriodCode" AS code,period."Name" AS name,
      (${status}) AS status,
      ${gradingCloseSql('GREATEST(grading."ClosesAt",extension."ClosesAt")', 'term."EndDate"')} AS "closesAt"
    FROM "OJTSemesters" term JOIN "AcademicPeriods" period USING ("AcademicPeriodID")
    LEFT JOIN "OJTGradingWindows" grading ON grading."OJTSemesterID"=term."OJTSemesterID"
    LEFT JOIN "OJTGradingExtensions" extension ON extension."OJTSemesterID"=term."OJTSemesterID" AND extension."EnterpriseID"=$1
    WHERE period."Kind"='SEMESTER' AND (${status}) IN ('ACTIVE','PLANNED')
    ORDER BY period."StartDate",term."OJTSemesterID"`, [companyId]);
  return rows;
}

export async function internshipPage(c:PoolClient,companyId:number,filters:InternshipFilters,page?:Page){
    const args:unknown[]=[companyId],where=['a."EnterpriseID"=$1',visibleEnterpriseSemester('r."OJTSemesterID"')];
    const add=(sql:string,value:unknown)=>{args.push(value);where.push(sql.replace('?', '$'+args.length));};
    if(filters.studentId!==undefined)add('a."StudentID"=?',filters.studentId);
    if(filters.internshipId!==undefined)add('a."AssignmentID"=?',filters.internshipId);
    if(filters.ojtSemesterId!==undefined)add('official."OJTSemesterID"=?',filters.ojtSemesterId);
    if(filters.positionId!==undefined)add('a."PositionID"=?',filters.positionId);
    if(filters.status!==undefined)add(`COALESCE(UPPER(a."Status"),'ASSIGNED')=?`,filters.status);
    if(filters.search!==undefined){args.push('%'+filters.search+'%');where.push(`(s."StudentCode" ILIKE $${args.length} OR u."FullName" ILIKE $${args.length})`);}
    const sql = `SELECT a."AssignmentID" AS id,a."EnterpriseID" AS "companyId",a."StudentID" AS "studentId",official."OJTSemesterID" AS "ojtSemesterId",a."PositionID" AS "positionId",co."ApplicationID" AS "applicationId",r."RegistrationID" AS "registrationId",${student} AS student,${position} AS position,
      a."CoordinationID" AS "coordinationId",a."EnterpriseSupervisorName" AS "enterpriseSupervisorName",
      a."StartDate" AS "startDate",a."EndDate" AS "endDate",a."Status" AS status,
      official."Name" AS "officialSemesterName",
      ${gradingCloseSql('GREATEST(grading."ClosesAt",extension."ClosesAt")', 'official."EndDate"')} AS "gradingClosesAt",
      (CASE WHEN a."OfficialOJTSemesterID" IS NOT NULL THEN ${academicPeriodStatusSql('official')}
        ELSE ${enterpriseWorkPeriodStatusSql('period','term')} END) AS "periodStatus",
      CASE WHEN recruitment_round."WindowID" IS NULL THEN NULL ELSE jsonb_build_object(
        'id',recruitment_round."WindowID",'name',recruitment_round."Name",'status',recruitment_round."Status",
        'periodStatus',CASE
          WHEN recruitment_round."Status"='CLOSED' OR recruitment_round."ResultsFinalizedAt" IS NOT NULL
            OR recruitment_round."EndsAt"<=statement_timestamp() OR (${enterpriseSemesterStatusSql('period','term')}) IN ('CLOSED','ARCHIVED') THEN 'CLOSED'
          WHEN recruitment_round."Status"='OPEN' AND recruitment_round."StartsAt"<=statement_timestamp() THEN 'ACTIVE'
          ELSE NULL END) END AS "recruitmentRound",
      COALESCE((SELECT ja."ApplicationSnapshot"->'application' FROM "JobApplications" ja WHERE ja."ApplicationID"=co."ApplicationID"),r."Application")-'cvUrl' AS application,${applicationDetails} AS "jobApplication",
      CASE WHEN supervisor."UserID" IS NULL THEN NULL ELSE jsonb_build_object('id',supervisor."UserID",'fullName',supervisor."FullName",'email',supervisor."Email",'phone',supervisor."Phone") END AS "academicSupervisor",
      CASE WHEN v."EvaluationID" IS NULL THEN NULL ELSE jsonb_build_object(
        'id',v."EvaluationID",'templateId',v."TemplateID",'scoreDetails',v."ScoreDetails",'evaluatedBy',v."EvaluatedBy",'completionScore',v."CompletionScore",'attitudeScore',v."AttitudeScore",
        'skillScore',v."SkillScore",'overallScore',v."OverallScore",'comments',v."Comments",'criteria',tmpl."Criteria",
        'status',v."Status",'evaluatedAt',v."EvaluatedAt") END AS evaluation,
      ${templateField},CASE WHEN result."ResultID" IS NULL THEN NULL ELSE jsonb_build_object('id',result."ResultID",'status',result."Status",'version',result."Version",'officialScore',result."OfficialScore",'outcome',result."Outcome",'publishedAt',result."PublishedAt") END AS result,
      result."Status" AS "resultStatus",(COALESCE(v."Status"='SUBMITTED',false) OR result."ResultID" IS NOT NULL) AS "evaluationLocked"
      FROM "InternshipAssignments" a
      JOIN "StudentEnterpriseCoordination" co ON co."CoordinationID"=a."CoordinationID"
      JOIN "OJTRegistrations" r ON r."RegistrationID"=co."RegistrationID"
      JOIN "OJTSemesters" term ON term."OJTSemesterID"=r."OJTSemesterID"
      JOIN "OJTSemesters" official ON official."OJTSemesterID"=COALESCE(a."OfficialOJTSemesterID",r."OJTSemesterID")
      LEFT JOIN "OJTGradingWindows" grading ON grading."OJTSemesterID"=official."OJTSemesterID"
      LEFT JOIN "OJTGradingExtensions" extension ON extension."OJTSemesterID"=grading."OJTSemesterID" AND extension."EnterpriseID"=a."EnterpriseID"
      LEFT JOIN "AcademicPeriods" period ON period."AcademicPeriodID"=term."AcademicPeriodID"
      LEFT JOIN "JobApplications" accepted_application ON accepted_application."ApplicationID"=co."ApplicationID"
      LEFT JOIN "RecruitmentPosts" accepted_post ON accepted_post."PostID"=accepted_application."PostID"
      LEFT JOIN "OJTRegistrationWindows" intake_window ON intake_window."WindowID"=r."WindowID"
      LEFT JOIN "RecruitmentWindows" recruitment_round
        ON recruitment_round."WindowID"=COALESCE(accepted_post."WindowID",intake_window."RecruitmentRoundID")
        AND recruitment_round."OJTSemesterID"=r."OJTSemesterID"
      JOIN "Students" s ON s."StudentID"=a."StudentID"
      JOIN "Users" u ON u."UserID"=s."UserID"
      JOIN "InternshipPositions" p ON p."PositionID"=a."PositionID"
      LEFT JOIN "Users" supervisor ON supervisor."UserID"=a."AcademicSupervisorID"
      LEFT JOIN "InternshipEvaluations" v ON v."AssignmentID"=a."AssignmentID"
      LEFT JOIN ${officialEvaluationRelation} result ON result."AssignmentID"=a."AssignmentID"
      LEFT JOIN LATERAL (${roundGradingCriteriaSelection('official."OJTSemesterID"','a."EnterpriseID"','recruitment_round."WindowID"')}) applicable_template ON true
      LEFT JOIN "AssessmentTemplates" tmpl ON tmpl."TemplateID"=CASE WHEN v."Status"='SUBMITTED' THEN v."TemplateID" ELSE applicable_template."TemplateID" END
      WHERE ${where.join(' AND ')}`;
    const items = (await c.query(
      page !== undefined
        ? `${sql} ORDER BY a."AssignmentID" DESC LIMIT $${args.length+1} OFFSET $${args.length+2}`
        : `${sql} ORDER BY a."AssignmentID" DESC`,
      page !== undefined ? [...args,page.limit,page.offset] : args
    )).rows;
    const total = (await c.query(`SELECT count(*)::int AS n FROM (${sql}) internships`,args)).rows[0].n;
return {items,total};
}
