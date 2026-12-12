import type { PoolClient } from 'pg';
import type { Row } from '../ojt-registration/windows/window.types';
import { officialEvaluationRelation } from '../ojt-results/results/official-evaluation';
import { scoringSemesterJoin } from '../ojt-results/scoring/scoring-semester.repository';
import { assignmentField,registrationField,staffContextFields,templateField } from './context-fields';

export const configs = {
  companies: { table:'Enterprises', id:'EnterpriseID', fields:{code:'EnterpriseCode',name:'Name',address:'Address',industry:'Industry',contactPersonName:'ContactPersonName',contactPhone:'ContactPhone',contactEmail:'ContactEmail',isPriorityPartner:'IsPriorityPartner',status:'Status',createdAt:'CreatedAt'} },
  positions: { table:'InternshipPositions', id:'PositionID', fields:{companyId:'EnterpriseID',ojtSemesterId:'OJTSemesterID',recruitmentCode:'RecruitmentCode',title:'Title',description:'Description',requiredSkills:'RequiredSkills',preferredSkills:'PreferredSkills',suitableMajors:'SuitableMajors',otherRequirements:'OtherRequirements',capacity:'Capacity',remainingSlots:'RemainingSlots',status:'Status',location:'Location',workMode:'WorkMode'} },
  coordinations: { table:'StudentEnterpriseCoordination', id:'CoordinationID', fields:{source:'Source',coordinationReason:'CoordinationReason',applicationId:'ApplicationID',registrationId:'RegistrationID',companyId:'EnterpriseID',positionId:'PositionID',coordinatedBy:'CoordinatedBy',coordinatedAt:'CoordinatedAt',decision:'Decision',decisionAt:'DecisionAt',rejectReason:'RejectReason',previousCoordinationId:'PreviousCoordinationID'} },
  assignments: { table:'InternshipAssignments', id:'AssignmentID', fields:{coordinationId:'CoordinationID',studentId:'StudentID',companyId:'EnterpriseID',positionId:'PositionID',academicSupervisorId:'AcademicSupervisorID',enterpriseSupervisorName:'EnterpriseSupervisorName',startDate:'StartDate',endDate:'EndDate',status:'Status'} },
  evaluations: { table:'InternshipEvaluations', id:'EvaluationID', fields:{templateId:'TemplateID',scoreDetails:'ScoreDetails',assignmentId:'AssignmentID',evaluatedBy:'EvaluatedBy',evaluatedAt:'EvaluatedAt',completionScore:'CompletionScore',attitudeScore:'AttitudeScore',skillScore:'SkillScore',overallScore:'OverallScore',comments:'Comments',status:'Status'} },
} as const;

export type Resource=keyof typeof configs;

export async function findCatalogRows(c:PoolClient,resource:Resource,params:Row,exactKey:string,p:{limit:number;offset:number}){
    const args:unknown[]=[],filters:string[]=resource==='evaluations'?["t.\"Status\"='SUBMITTED'"]:[];
    const add=(col:string,value:unknown)=>{args.push(value);filters.push(`${col}=$${args.length}`);};
    if(exactKey&&params[exactKey]!==undefined)add(`t."${configs[resource].id}"`,params[exactKey]);
    if(resource==='companies'||resource==='positions')filters.push('t."DeletedAt" IS NULL');
    let from=`FROM "${configs[resource].table}" t`;
    let extras='',companyColumn='t."EnterpriseID"';
    if(resource==='positions'){
      from+=' JOIN "Enterprises" e ON e."EnterpriseID"=t."EnterpriseID"';
      extras=`,e."Name" AS "companyName",public."RecruitmentOccupiedSlots"(t."PositionID") AS "Occupied"`;
    }
    if(['coordinations','assignments','evaluations'].includes(resource)){
      if(resource==='coordinations')from+=' JOIN "OJTRegistrations" r ON r."RegistrationID"=t."RegistrationID"';
      else {if(resource==='evaluations')from+=' JOIN "InternshipAssignments" a ON a."AssignmentID"=t."AssignmentID"';from+=` JOIN "StudentEnterpriseCoordination" co ON co."CoordinationID"=${resource==='assignments'?'t':'a'}."CoordinationID" JOIN "OJTRegistrations" r ON r."RegistrationID"=co."RegistrationID"`;}
      companyColumn=resource==='evaluations'?'a."EnterpriseID"':'t."EnterpriseID"';
      from+=` JOIN "Students" s ON s."StudentID"=r."StudentID" JOIN "Users" u ON u."UserID"=s."UserID" JOIN "Enterprises" e ON e."EnterpriseID"=${companyColumn}`;
      const semesterColumn=resource==='evaluations'?'scoring_term."OJTSemesterID"':'r."OJTSemesterID"';
      if(resource==='evaluations')from+=' '+scoringSemesterJoin('t');
      extras=`,s."StudentCode" AS "studentCode",u."FullName" AS "fullName",${semesterColumn} AS "ojtSemesterId",r."StudentID" AS "studentId",e."Name" AS "companyName"`;
      if(resource==='assignments'){
        from+=` JOIN "InternshipPositions" pos ON pos."PositionID"=t."PositionID" LEFT JOIN "Users" supervisor ON supervisor."UserID"=t."AcademicSupervisorID" LEFT JOIN "InternshipEvaluations" ev ON ev."AssignmentID"=t."AssignmentID" AND ev."Status"='SUBMITTED' LEFT JOIN ${officialEvaluationRelation} outcome ON outcome."AssignmentID"=t."AssignmentID"`;
        extras+=`,pos."Title" AS "positionTitle",
          jsonb_build_object('id',s."StudentID",'studentCode',s."StudentCode",'fullName',u."FullName",'email',u."Email",'phone',u."Phone") AS student,
          jsonb_build_object('id',e."EnterpriseID",'code',e."EnterpriseCode",'name',e."Name",'contactPersonName',e."ContactPersonName",'contactPhone',e."ContactPhone",'contactEmail',e."ContactEmail") AS company,
          jsonb_build_object('id',pos."PositionID",'code',pos."RecruitmentCode",'title',pos."Title",'description',pos."Description",'requiredSkills',pos."RequiredSkills",'preferredSkills',pos."PreferredSkills",'suitableMajors',pos."SuitableMajors",'otherRequirements',pos."OtherRequirements",'location',pos."Location",'workMode',pos."WorkMode",'ojtSemesterId',pos."OJTSemesterID") AS position,
          CASE WHEN supervisor."UserID" IS NULL THEN NULL ELSE jsonb_build_object('id',supervisor."UserID",'fullName',supervisor."FullName",'email',supervisor."Email",'phone',supervisor."Phone") END AS "academicSupervisor",
          CASE WHEN ev."EvaluationID" IS NULL THEN NULL ELSE jsonb_build_object('id',ev."EvaluationID",'templateId',ev."TemplateID",'scoreDetails',ev."ScoreDetails",'completionScore',ev."CompletionScore",'attitudeScore',ev."AttitudeScore",'skillScore',ev."SkillScore",'overallScore',ev."OverallScore",'comments',ev."Comments",'status',ev."Status",'evaluatedBy',ev."EvaluatedBy",'evaluatedAt',ev."EvaluatedAt") END AS evaluation,
          CASE WHEN outcome."ResultID" IS NULL THEN NULL ELSE jsonb_build_object('id',outcome."ResultID",'status',outcome."Status",'version',outcome."Version",'officialScore',outcome."OfficialScore",'outcome',outcome."Outcome",'publishedAt',outcome."PublishedAt",'evaluationLocked',true) END AS result`;
      }
      if(resource==='coordinations'||resource==='evaluations'){
        from+=` JOIN "InternshipPositions" pos ON pos."PositionID"=${resource==='evaluations'?'a':'t'}."PositionID"`;
        extras+=','+staffContextFields+','+registrationField;
        if(resource==='evaluations'){from+=' LEFT JOIN "AssessmentTemplates" tmpl ON tmpl."TemplateID"=t."TemplateID"';extras+=','+templateField+','+assignmentField;}
      }
      for(const [key,col] of Object.entries({ojtSemesterId:semesterColumn,studentId:'r."StudentID"',registrationId:'t."RegistrationID"',assignmentId:'t."AssignmentID"',positionId:resource==='evaluations'?'a."PositionID"':'t."PositionID"'}))if(params[key]!==undefined&&key!==exactKey)add(col,params[key]);
      if(params.search!==undefined){args.push('%'+params.search+'%');filters.push(`(s."StudentCode" ILIKE $${args.length} OR u."FullName" ILIKE $${args.length})`);}
    }else if(params.search!==undefined){args.push('%'+params.search+'%');filters.push(resource==='companies'?`(t."Name" ILIKE $${args.length} OR t."EnterpriseCode" ILIKE $${args.length})`:`(t."Title" ILIKE $${args.length} OR t."RecruitmentCode" ILIKE $${args.length})`);}
    if(resource!=='companies'&&params.companyId!==undefined)add(companyColumn,params.companyId);
    if(resource==='positions'&&params.ojtSemesterId!==undefined)add('t."OJTSemesterID"',params.ojtSemesterId);
    if(resource==='evaluations'&&params.templateId!==undefined)add('t."TemplateID"',params.templateId);
    if(params.status!==undefined||params.decision!==undefined){
      add(resource==='coordinations'?`COALESCE(UPPER(t."Decision"),'PENDING')`:'t."Status"',resource==='evaluations'?params.status:params.decision??params.status);
    }
    const where=filters.length?' WHERE '+filters.join(' AND '):'';
    const count=(await c.query(`SELECT count(*)::int AS n ${from}${where}`,args)).rows[0].n;
    if(resource==='companies'){
      let activityScope='';
      if(params.activityAcademicPeriodId!==undefined){
        args.push(params.activityAcademicPeriodId);
        activityScope=` AND activity."OJTSemesterID" IN (
          SELECT term."OJTSemesterID" FROM "OJTSemesters" term
          WHERE term."AcademicPeriodID"=$${args.length})`;
      }else if(params.activityAcademicYearId!==undefined){
        args.push(params.activityAcademicYearId);
        activityScope=` AND activity."OJTSemesterID" IN (
          SELECT term."OJTSemesterID" FROM "OJTSemesters" term
          WHERE term."AcademicYearID"=$${args.length})`;
      }
      // Seeded company dates are Vietnam wall-clock times. Account imports have an absolute timestamp.
      extras=`,GREATEST(COALESCE(
        (SELECT min(batch."CreatedAt") FROM "AccountImportRows" imported
         JOIN "AccountImportBatches" batch ON batch."BatchID"=imported."BatchID"
         JOIN "EnterpriseUsers" account ON account."UserID"=imported."UserID"
         WHERE account."EnterpriseID"=t."EnterpriseID" AND imported."SourceCode"=t."EnterpriseCode"
         AND batch."Kind"='ENTERPRISE' AND imported."Action"='CREATED'),
        t."CreatedAt" AT TIME ZONE 'Asia/Ho_Chi_Minh'),
        (SELECT max(activity."PublishedAt") FROM "RecruitmentPosts" activity
         WHERE activity."EnterpriseID"=t."EnterpriseID" AND activity."ArchivedAt" IS NULL
         AND activity."Status" IN ('PUBLISHED','CLOSED')${activityScope}),
        (SELECT max(GREATEST(
           CASE WHEN activity."Decision"='ACCEPTED' THEN activity."DecisionAt"::timestamptz END,
           receipt."ReceivedAt"))
         FROM "StudentEnterpriseCoordination" activity
         LEFT JOIN "OJTActualReceipts" receipt ON receipt."CoordinationID"=activity."CoordinationID"
         WHERE activity."EnterpriseID"=t."EnterpriseID"${activityScope})) AS "latestActivityAt"`;
    }
    const rows=(await c.query(`SELECT t.*${extras} ${from}${where} ORDER BY t."${configs[resource].id}" DESC LIMIT $${args.length+1} OFFSET $${args.length+2}`,[...args,p.limit,p.offset])).rows;
    return {count,rows};
}

export const findCompanyProfile = (c:PoolClient, params:any[]) =>
  c.query('SELECT * FROM "Enterprises" WHERE "EnterpriseID"=$1 AND "DeletedAt" IS NULL', params);

export const findCompanyRepresentatives = (c:PoolClient, params:any[]) =>
  c.query(`
      SELECT eu."EnterpriseUserID" AS id, u."FullName" AS "fullName",
        eu."PositionTitle" AS "positionTitle", u."Email" AS email
      FROM "EnterpriseUsers" eu
      JOIN "Users" u ON u."UserID"=eu."UserID"
      WHERE eu."EnterpriseID"=$1
      ORDER BY eu."EnterpriseUserID"
    `, params);

export const findCatalogRecord = (c:PoolClient, cfg: {table:string;id:string}, lock:boolean, params:any[]) =>
  c.query(`SELECT * FROM "${cfg.table}" WHERE "${cfg.id}"=$1${lock?' FOR UPDATE':''}`, params);

export const saveCatalogRecord = (c:PoolClient, cfg: {table:string;id:string}, cols:string[], args:any[], id:number|undefined, params:any[]) =>
  c.query(id?`UPDATE "${cfg.table}" SET ${cols.map((k,i)=>`"${k}"=$${i+1}`).join(',')} WHERE "${cfg.id}"=$${args.length+1} RETURNING *`:`INSERT INTO "${cfg.table}" (${cols.map(k=>`"${k}"`).join(',')}) VALUES (${cols.map((_,i)=>`$${i+1}`).join(',')}) RETURNING *`, params);

export const countCatalogHistory = (c:PoolClient, params:any[]) =>
  c.query('SELECT count(*)::int AS n FROM "AuditLogs" WHERE "EntityType"=$1 AND "EntityID"=$2', params);

export const findCatalogHistory = (c:PoolClient, params:any[]) =>
  c.query(`SELECT "LogID" AS id,"UserID" AS "actorId","Action" AS action,"Detail"::jsonb AS detail,"ActionAt" AS "createdAt" FROM "AuditLogs" WHERE "EntityType"=$1 AND "EntityID"=$2 ORDER BY "LogID" DESC LIMIT $3 OFFSET $4`, params);

export const countCoordinationChain = (c:PoolClient, params:any[]) =>
  c.query('SELECT count(*)::int AS n FROM "StudentEnterpriseCoordination" WHERE "RegistrationID"=$1', params);

export const findCoordinationChain = (c:PoolClient, params:any[]) =>
  c.query('SELECT * FROM "StudentEnterpriseCoordination" WHERE "RegistrationID"=$1 ORDER BY "CoordinationID" DESC LIMIT $2 OFFSET $3', params);
