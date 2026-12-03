import type { PoolClient } from 'pg';
import { readTransaction } from '../../../database/read-transaction';
import type { Actor } from "../../../shared/actor.types";
import { inputError as invalid } from '../../../shared/errors';
import { pagination } from '../../../shared/validation/pagination';
import { enumValue,positiveId } from '../../../shared/validation/primitives';
import { eligibility,history,officialEligibilityWithClient } from '../../eligibility/checks/eligibility.service';
import { enrichListRows } from '../../list-context/list-context.repository';
import { curriculumWithClient,summaryWithClient,supplementaryWithClient } from '../../student-portal/academic/academic.service';
import type { AssessmentReadContext } from '../../student-portal/academic/assessment-read-context';
import { loadAcademicProgress,progressFromData } from '../progress/academic-progress';
import { studentRecruitmentAssignment } from '../registrations/recruitment-assignment.service';
import * as profileRepo from './student-profile.repository';

type Row = Record<string, any>;

export async function studentProfile(id:number,params:Row,actor:Actor,existingClient?:PoolClient,assessment?:AssessmentReadContext) {
  const section=enumValue(params.section??'all',['all','academicProgress'],'section');
  const sections=['academicProgress','courseResults','comboSelections','ojtRegistrations','eligibility','eligibilityChecks','comboHistory','academic','curriculum','recruitmentAssignment'];
  const allowed=['section','include','resultsPage','resultsLimit','courseId','academicPeriodId','courseStatus','ojtPage','ojtLimit','ojtSemesterId','checksPage','checksLimit','comboPage','comboLimit'];
  if(params.include!==undefined&&(typeof params.include!=='string'||!params.include.length))throw invalid('include must be a comma-separated list.');
  if(params.include!==undefined&&params.section!==undefined)throw invalid('Use include or section, not both.');
  // A bare profile read returns identity/summary fields only. Detail sections are
  // opt-in so list and profile screens do not pay for academic history by default.
  const selectedSections=params.include===undefined?(section==='academicProgress'?['academicProgress']:[]):params.include.split(',');
  if(selectedSections.some((key:string)=>!sections.includes(key))||new Set(selectedSections).size!==selectedSections.length)throw invalid('Unknown or duplicate profile include section.');
  const includes=new Set<string>(selectedSections);
  const needsEligibility=includes.has('academic')||includes.has('eligibility');
  const needsProgress=includes.has('academicProgress')||needsEligibility;
  const checksPage=pagination({page:params.checksPage,limit:params.checksLimit},[]);
  const comboPage=pagination({page:params.comboPage,limit:params.comboLimit},[]);
  for(const key of Object.keys(params))if(!allowed.includes(key))throw invalid('Unknown profile parameter: '+key);
  const resultsPage=pagination({page:params.resultsPage,limit:params.resultsLimit},[]);
  const ojtPage=pagination({page:params.ojtPage,limit:params.ojtLimit},[]);
  if([resultsPage,ojtPage,checksPage,comboPage].some(p=>p.offset>2147483647))throw invalid('Pagination exceeds allowed range.');
  const selected=params.ojtSemesterId===undefined?null:positiveId(params.ojtSemesterId,'ojtSemesterId');
  const onlyCourseResults=includes.size===1&&includes.has('courseResults');
  return readTransaction(async c=>{
    const profile=await profileRepo.profile(c,id,onlyCourseResults);
    if(!profile)throw invalid('Student not found.',404,'STUDENT_NOT_FOUND');
    if(!['ADMIN','ACADEMIC'].includes(actor.roleCode)&&(actor.roleCode!=='STUDENT'||profile.userId!==actor.userId))throw invalid('You cannot access this student.',403,'FORBIDDEN');
    if(selected&&!(await profileRepo.semesterExists(c,selected)))throw invalid('OJT semester not found.',404,'OJT_SEMESTER_NOT_FOUND');
    const source=needsProgress?await loadAcademicProgress(c,id):undefined;
    if(assessment)assessment.source=source;
    const academicProgress=source?progressFromData(source):undefined;
    const output:Row={...profile};
    if(includes.has('academicProgress'))output.academicProgress=academicProgress;
    if(includes.has('courseResults')) {
      const filters:profileRepo.ResultFilters={};
      if(params.courseId!==undefined)filters.courseId=positiveId(params.courseId,'courseId');
      if(params.academicPeriodId!==undefined)filters.academicPeriodId=positiveId(params.academicPeriodId,'academicPeriodId');
      if(params.courseStatus!==undefined)filters.courseStatus=enumValue(params.courseStatus,['PASSED','FAILED','IN_PROGRESS','WITHDRAWN','RECOGNIZED'],'courseStatus');
      const matches=(row:Row)=>(params.courseId===undefined||row.courseId===positiveId(params.courseId,'courseId'))&&(params.academicPeriodId===undefined||row.academicPeriodId===positiveId(params.academicPeriodId,'academicPeriodId'))&&(params.courseStatus===undefined||row.status===params.courseStatus);
      const rows=source?.attempts.filter(matches);
      const total=rows?rows.length:await profileRepo.courseResultCount(c,id,filters);
      const order=(a:Row,b:Row)=>Number(!!b.periodStartDate)-Number(!!a.periodStartDate)||(b.periodStartDate&&a.periodStartDate?new Date(b.periodStartDate).getTime()-new Date(a.periodStartDate).getTime():0)||b.attemptNumber-a.attemptNumber||b.id-a.id;
      const items=rows?rows.sort(order).slice(resultsPage.offset,resultsPage.offset+resultsPage.limit):await profileRepo.courseResultPage(c,id,filters,resultsPage.limit,resultsPage.offset);
      output.courseResults={items:await enrichListRows(c,items),total,page:resultsPage.page,limit:resultsPage.limit};
    }
    if(includes.has('comboSelections')){
    const comboSelections=await profileRepo.comboSelections(c,id,profile.programId);
    output.comboSelections=comboSelections;
    }
    let registrationSemester: number | null | undefined;
    if(includes.has('ojtRegistrations')){
    const totalOjt=await profileRepo.registrationCount(c,id,selected);
    const registrations=await profileRepo.registrationPage(c,id,selected,ojtPage.limit,ojtPage.offset,actor.roleCode==='STUDENT');
    for(const registration of registrations){
      const {cvUrl,...application}=registration.application??{};
      registration.application={...application,cv:profile.cv};
    }
    if (!selected && ojtPage.offset===0) registrationSemester=registrations[0]?.ojtSemesterId ?? null;
    output.ojtRegistrations={items:registrations,total:totalOjt,page:ojtPage.page,limit:ojtPage.limit};
    }
    const recruitmentAssignment=includes.has('recruitmentAssignment')?await studentRecruitmentAssignment(c,id):null;
    if(includes.has('recruitmentAssignment'))output.recruitmentAssignment=recruitmentAssignment;
    // Assignment lookup and fallback semester discovery are only needed for
    // sections that calculate semester-scoped academic/eligibility data.
    const semesterId=selected??recruitmentAssignment?.ojtSemesterId??registrationSemester??(needsEligibility?
      await profileRepo.latestRegistrationSemester(c,id)??await profileRepo.defaultSemester(c,id)??null:null);
    output.ojtSemesterId=semesterId;
    const decision=semesterId&&(includes.has('eligibility')||includes.has('academic'))?await eligibility(id,{ojtSemesterId:semesterId},c,academicProgress,source):null;
    const official=decision?decision.official:(semesterId&&needsEligibility?await officialEligibilityWithClient(c,id,semesterId,{lockSource:false,progress:academicProgress}):null);
    if(needsEligibility){output.officialEligibility=official;output.officialDecision=!official||official.isStale?'REVIEW_REQUIRED':official.status;}
    if(includes.has('eligibility'))output.eligibility=decision;
    if(includes.has('eligibilityChecks'))output.eligibilityChecks=await history(id,{...(selected?{ojtSemesterId:selected}:{}),page:params.checksPage,limit:params.checksLimit},c);
    if(includes.has('academic')){
      const academic=semesterId?await summaryWithClient(c,id,semesterId,source,decision??undefined,assessment):null;
      // Risk output consumes the assessment and course plan, not the supplementary
      // course picker or profile display metadata. Default profile reads are unchanged.
      output.academic=academic?(assessment?academic:{...academic,supplementaryCourses:await supplementaryWithClient(c,id,profile.programId,academic)}):null;
    }
    if(includes.has('curriculum')){
      output.curriculum=profile.program?.status==='PUBLISHED'?await curriculumWithClient(c,id,profile.programId):null;
      output.curriculumStatus=profile.program?.status??'NOT_ASSIGNED';
    }
    if(includes.has('comboHistory')){
      const comboHistory=await profileRepo.comboHistoryPage(c,id,comboPage.limit,comboPage.offset);
      const total=await profileRepo.comboHistoryCount(c,id);
      output.comboHistory={items:await enrichListRows(c,comboHistory),total,page:comboPage.page,limit:comboPage.limit};
    }
    return assessment?output:(await enrichListRows(c,[output]))[0];
  },existingClient);
}
