import type { PoolClient } from 'pg';
import type { Actor } from '../../../shared/actor.types';
import { calculatedEligibilitySql,latestOjt202PassedSql } from '../../eligibility/official-results/frontend-results.repository';
import { recruitmentRosterSql } from '../../eligibility/recruitment-roster/recruitment-roster.repository';
import type { Row } from '../../ojt-registration/windows/window.types';

export const findOwnStudent = async (c:PoolClient,actor:Actor):Promise<Row|undefined> => {
 const s=(await c.query(`SELECT s.*,u."FullName",u."Email",u."Phone",p."CohortID",p."GroupCode",p."EntryAcademicPeriodID",to_jsonb(tp)->>'Status' AS "ProgramStatus",tp."SpecializationID"
 FROM "Students" s JOIN "Users" u ON u."UserID"=s."UserID" LEFT JOIN "StudentAcademicPlacements" p ON p."StudentID"=s."StudentID"
 LEFT JOIN "TrainingPrograms" tp ON tp."ProgramID"=s."ProgramID" WHERE ${actor.studentId!=null?'s."StudentID"=$1 AND s."UserID"=$2':'s."UserID"=$1'} AND s."DeletedAt" IS NULL`,actor.studentId!=null?[actor.studentId,actor.userId]:[actor.userId])).rows[0];
 return s;
};

type Filters={status:string|null;phase?:string;academicPeriodId?:number;ojtSemesterId?:number};

const periodFields=`jsonb_build_object('id',p."AcademicPeriodID",'code',p."PeriodCode",'name',p."Name",'kind',p."Kind",'startDate',p."StartDate",'endDate',p."EndDate") AS period,
 jsonb_build_object('id',o."OJTSemesterID",'code',o."SemesterCode",'name',o."Name") AS semester`;

export async function listStudentWindows(c:PoolClient,kind:'ojt'|'combo',s:Row,filters:Filters,page:{limit:number;offset:number},view:'full'|'catalog'|'rounds'){
 const rounds=view==='rounds',catalog=view==='catalog'||rounds,args:unknown[]=[s.StudentID],where=[`w."Status"<>'DRAFT'`];
 const add=(condition:string,value:unknown)=>{args.push(value);where.push(condition.replace('?',`$${args.length}`));};
 if(filters.status)add('w."Status"=?',filters.status);
 let from:string;
 if(kind==='combo'){
  from=`FROM "ComboRegistrationWindows" w JOIN "ComboWindowStudents" own ON own."WindowID"=w."WindowID" AND own."StudentID"=$1`;
  if(filters.phase)add('w."Phase"=?',filters.phase);
  if(filters.academicPeriodId)add('w."AcademicPeriodID"=?',filters.academicPeriodId);
 }else{
  from='FROM "OJTRegistrationWindows" w';
  if(rounds){from+=' JOIN "RecruitmentWindows" rw ON rw."WindowID"=w."RecruitmentRoundID" AND rw."OJTSemesterID"=w."OJTSemesterID"';
   where.push(`rw."Status" IN ('OPEN','CLOSED') AND rw."StartsAt"<=statement_timestamp() AND w."StartsAt"<=statement_timestamp()`);}
  if(!rounds)where.push(`(EXISTS (SELECT 1 FROM (${recruitmentRosterSql}) roster WHERE roster."StudentID"=$1 AND roster."OJTSemesterID"=w."OJTSemesterID" AND roster."RoundID" IS NOT NULL AND (w."RecruitmentRoundID" IS NULL OR roster."RoundID"=w."RecruitmentRoundID"))
   OR EXISTS (SELECT 1 FROM ojt_history."StudentEligibilityItems" h WHERE h."StudentID"=$1 AND h."OJTSemesterID"=w."OJTSemesterID")
   OR EXISTS (SELECT 1 FROM "Students" eligible_student JOIN "Users" eligible_user ON eligible_user."UserID"=eligible_student."UserID"
    JOIN "StudentOJTCalculatedResults" eligible_saved USING ("StudentID")
    WHERE eligible_student."StudentID"=$1 AND eligible_student."DeletedAt" IS NULL AND eligible_student."Status"='ACTIVE'
    AND eligible_user."Status"='ACTIVE' AND eligible_saved."Status"='ELIGIBLE'
    AND COALESCE(((${calculatedEligibilitySql('eligible_student')}) ->> 'isStale')::boolean,true)=false
    AND NOT ${latestOjt202PassedSql('eligible_student')}))`);
  for(const [key,value,type]of [['programIds',s.ProgramID,'int'],['cohortIds',s.CohortID,'int'],['majorIds',s.SpecializationID,'int'],['studentIds',s.StudentID,'int'],['groupCodes',s.GroupCode,'text']] as const){
   const parameter=key==='studentIds'?'$1':`$${args.push(value??null)}`;
   where.push(`(NOT (w."Scope" ? '${key}') OR w."Scope"->'${key}' @> jsonb_build_array(${parameter}::${type}))`);
  }
  if(filters.ojtSemesterId)add('w."OJTSemesterID"=?',filters.ojtSemesterId);
 }
 from+=' JOIN "AcademicPeriods" p ON p."AcademicPeriodID"=w."AcademicPeriodID" JOIN "OJTSemesters" o ON o."OJTSemesterID"=w."OJTSemesterID"';
 const filter=' WHERE '+where.join(' AND ');
 const extra=kind==='combo'?`,own."ProgramID" AS "RosterProgramID",own."ScopeSnapshot" AS "RosterSnapshot",
 GREATEST(w."EndsAt",COALESCE((SELECT max(ext."EndsAt") FROM "ComboExtensionStudents" es JOIN "ComboWindowExtensions" ext ON ext."ExtensionID"=es."ExtensionID" WHERE es."WindowID"=w."WindowID" AND es."StudentID"=$1),w."EndsAt")) AS "EffectiveEndsAt",
 (SELECT jsonb_build_object('comboId',ev."ProgramComboID",'courseIds',ev."CourseIDs",'choice',ev."ChoiceSnapshot",'submittedAt',ev."CreatedAt") FROM "StudentComboSelectionEvents" ev WHERE ev."WindowID"=w."WindowID" AND ev."StudentID"=$1 AND ev."EventType"='SUBMITTED' ORDER BY ev."EventID" DESC LIMIT 1) AS selection`:
 catalog?'':`,(SELECT jsonb_build_object('id',r."RegistrationID",'status',r."Status",'application',r."Application",'registeredAt',r."RegisteredAt",
 'latestDecision',(SELECT co."Decision" FROM "StudentEnterpriseCoordination" co WHERE co."RegistrationID"=r."RegistrationID" ORDER BY co."CoordinationID" DESC LIMIT 1))
 FROM "OJTRegistrations" r WHERE r."StudentID"=$1 AND r."OJTSemesterID"=w."OJTSemesterID") AS registration`;
 const ongoing=`rw."Status"='OPEN' AND rw."EndsAt">statement_timestamp()`;
 const roundFields=rounds?`,rw."Name" AS "RoundName",(${ongoing}) AS "RoundOngoing"`:'';
 const ordering=rounds?`(${ongoing}) DESC,rw."StartsAt" DESC,`:'';
 const rows=(await c.query(`SELECT count(*) OVER()::int AS "totalRows",clock_timestamp() AS "checkedAt",w.*,${periodFields}${extra}${roundFields} ${from}${filter} ORDER BY ${ordering}w."WindowID" DESC LIMIT $${args.length+1} OFFSET $${args.length+2}`,[...args,page.limit,page.offset])).rows;
 const total=rows[0]?.totalRows??(page.offset?(await c.query('SELECT count(*)::int AS n '+from+filter,args)).rows[0].n:0);
 return {rows,total};
}
