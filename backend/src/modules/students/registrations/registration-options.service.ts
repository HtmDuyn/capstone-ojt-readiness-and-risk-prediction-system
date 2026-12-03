import type { PoolClient } from 'pg';
import { readTransaction } from '../../../database/read-transaction';
import type { Actor } from "../../../shared/actor.types";
import { inputError as invalid } from '../../../shared/errors';
import { pagination } from '../../../shared/validation/pagination';
import { enumValue,positiveId } from '../../../shared/validation/primitives';
import { activeChoice } from '../../combo-registration/combo.repository';
import { purpose } from '../../combo-registration/combo.validation';
import { assertRosterContext } from '../../combo-registration/selection.service';
import { combos } from '../../curriculum/catalog/curriculum.repository';
import type { Row } from "../../ojt-registration/windows/window.types";
import { applicationAcademicEligibility,applicationBlockerMessages,applicationProgressBlockers,applicationRoundBlockers } from '../applications/ojt-application-policy';
import * as registrationRepo from './registration-options.repository';

const blockerLabels:Record<string,string>={
  STUDENT_OR_CURRICULUM_INACTIVE:'Hồ sơ sinh viên hoặc chương trình chưa sẵn sàng.',
  WINDOW_NOT_OPEN:'Đợt đăng ký chưa mở hoặc đã đóng.',WINDOW_NOT_STARTED:'Chưa đến thời gian đăng ký.',WINDOW_EXPIRED:'Đã hết hạn đăng ký.',
  COMBO_ROSTER_CHANGED:'Lộ trình hoặc hồ sơ đã thay đổi; cần Phòng đào tạo rà soát.',
  COMBO_OPTIONS_UNAVAILABLE:'Chưa có combo hợp lệ để lựa chọn.',REGISTRATION_ALREADY_EXISTS:'Hồ sơ đã được nộp hoặc đang được xử lý.',
  ACTUAL_PATHWAY_REQUIRED:'Chưa có lộ trình phù hợp với kỳ đăng ký.',OJT_REGISTRATION_SEMESTER_MISMATCH:'Chưa đúng kỳ chuyên ngành được đăng ký.',
  REGISTRATION_PERIOD_MISMATCH:'Kỳ đăng ký chưa khớp với kỳ OJT.',
  ELIGIBILITY_HANDOFF_STALE:'Kết quả xét OJT đã cũ do dữ liệu học vụ thay đổi; cần Phòng Đào tạo rà soát.',
  CONFIRMED_ELIGIBILITY_REQUIRED:'Chưa có kết quả xét OJT đủ điều kiện hiện hành.'
};

async function ownStudent(c:PoolClient,actor:Actor) {
 const row=await registrationRepo.findOwnStudent(c,actor);
 if(!row)throw invalid('Student profile not found.',404,'STUDENT_NOT_FOUND');
 return row;
}

async function blocker(work:()=>Promise<unknown>):Promise<string|null> {
  try{await work();return null;}catch(error:any){if(error.statusCode>=400&&error.statusCode<500)return error.errorCode??'ACADEMIC_CONTEXT_INVALID';throw error;}
}

// Student projections deliberately omit cohort rosters, raw Scope and staff summaries.
export async function studentWindows(kind:'ojt'|'combo',params:Row,actor:Actor,existingClient?:PoolClient) {
  if(actor.roleCode!=='STUDENT')throw invalid('Student role required.',403,'FORBIDDEN');
  const page=pagination(params,kind==='combo'?['phase','status','academicPeriodId']:['status','ojtSemesterId','view']);
  const view=kind==='ojt'?enumValue(params.view??'full',['full','catalog','rounds'],'view'):'full';
  const rounds=view==='rounds';
  const catalog=view==='catalog'||rounds;
  if(page.offset>2147483647)throw invalid('Pagination exceeds allowed range.');
  const status=params.status===undefined?null:enumValue(params.status,kind==='combo'?['DRAFT','OPEN','CLOSED','FINALIZED']:['DRAFT','OPEN','CLOSED'],'status');
  return readTransaction(async c=>{
    const s=await ownStudent(c,actor);
    const {rows,total}=await registrationRepo.listStudentWindows(c,kind,s,{
      status,
      phase:kind==='combo'&&params.phase!==undefined?enumValue(params.phase,['INITIAL','CONFIRMATION'],'phase'):undefined,
      academicPeriodId:kind==='combo'&&params.academicPeriodId!==undefined?positiveId(params.academicPeriodId,'academicPeriodId'):undefined,
      ojtSemesterId:kind==='ojt'&&params.ojtSemesterId!==undefined?positiveId(params.ojtSemesterId,'ojtSemesterId'):undefined,
    },page,view as 'full'|'catalog'|'rounds');
    if(catalog)return {studentId:s.StudentID,items:rows.map(w=>({id:w.WindowID,name:rounds?w.RoundName:w.Name,
      ...(rounds?{roundOngoing:w.RoundOngoing,recruitmentRoundId:w.RecruitmentRoundID}:{}),
      academicPeriodId:w.AcademicPeriodID,ojtSemesterId:w.OJTSemesterID,period:w.period,semester:w.semester,
      startsAt:w.StartsAt,endsAt:w.EndsAt,status:w.Status})),total,page:page.page,limit:page.limit};
    const now=rows[0]?.checkedAt;
    const options=kind==='combo'&&rows.length&&s.ProgramStatus==='PUBLISHED'?(await combos(c,s.ProgramID)).filter(b=>b.coursesReviewed&&b.choiceGroups.length&&purpose({ComboCode:b.code,SelectionGroup:b.selectionGroup})==='SPECIALIZATION'):[];
    const confirmed=kind==='combo'&&rows.length?(await activeChoice(c,s.StudentID,s.ProgramID))[0]??null:null;
    const items:Row[]=[];
    for(const w of rows){
      const end=w.EffectiveEndsAt??w.EndsAt,reasons:string[]=[];
      if(s.Status!=='ACTIVE'||(s.ProgramStatus!=null&&s.ProgramStatus!=='PUBLISHED'))reasons.push('STUDENT_OR_CURRICULUM_INACTIVE');
      if(w.Status!=='OPEN')reasons.push('WINDOW_NOT_OPEN');
      if(now<new Date(w.StartsAt))reasons.push('WINDOW_NOT_STARTED');
      if(now>=new Date(end))reasons.push('WINDOW_EXPIRED');
      let pathway:unknown=null;
      const contextIssue=await blocker(async()=>{
        if(kind==='combo')await assertRosterContext(c,{studentId:s.StudentID,programId:w.RosterProgramID,scopeSnapshot:w.RosterSnapshot});
        else pathway={admissionSource:'SAVED_ELIGIBILITY'};
      });
      if(contextIssue)reasons.push(contextIssue);
      if(kind==='combo'&&!options.length)reasons.push('COMBO_OPTIONS_UNAVAILABLE');
      const academic=kind==='ojt'?await applicationAcademicEligibility(c,s.StudentID,w.OJTSemesterID):null;
      const admission=academic?.admission??null;
      if(kind==='ojt')pathway={admissionSource:admission?.source??null};
      const roundBlockers=kind==='ojt'?await applicationRoundBlockers(c,w.RecruitmentRoundID):[];
      const isApplicationOpen=w.Status==='OPEN'&&now>=new Date(w.StartsAt)&&now<new Date(end)&&roundBlockers.length===0;
      if(academic)reasons.push(...academic.blockers,...await applicationProgressBlockers(c,s.StudentID,w.OJTSemesterID),...roundBlockers);
      items.push({id:w.WindowID,name:w.Name,academicPeriodId:w.AcademicPeriodID,ojtSemesterId:w.OJTSemesterID,
        period:w.period,semester:w.semester,startsAt:w.StartsAt,endsAt:w.EndsAt,effectiveEndsAt:end,status:w.Status,
        canSubmit:reasons.length===0,blockingReasons:reasons,blockingMessages:reasons.map(code=>applicationBlockerMessages[code]??blockerLabels[code]??'Lộ trình hoặc cấu hình đợt đăng ký chưa phù hợp.'),
        ...(kind==='combo'?{phase:w.Phase,initialWindowId:w.InitialWindowID,selection:w.selection,confirmedSelection:confirmed,
          reasonRequiredOnChange:!!(w.selection||confirmed),availableCombos:w.RosterProgramID===s.ProgramID?options:[]}:
          {requiredRelativeSemester:w.RequiredRelativeSemester,recruitmentRoundId:w.RecruitmentRoundID??null,
            isApplicationOpen,applicationStatus:isApplicationOpen?'OPEN':w.Status==='OPEN'&&now<new Date(w.StartsAt)?'UPCOMING':'CLOSED',
            pathway,registration:w.registration,admissionEligibility:admission})});
    }
    return {studentId:s.StudentID,student:{id:s.StudentID,studentCode:s.StudentCode,fullName:s.FullName,email:s.Email,phone:s.Phone},items,total,page:page.page,limit:page.limit};
  },existingClient);
}
