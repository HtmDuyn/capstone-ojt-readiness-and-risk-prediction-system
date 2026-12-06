import { OJT_ROADMAP_TARGET_SEMESTER } from '../planning/course-plan.policy';
import type { Row } from '../student-context.service';
import { assessAcademicWarning } from './academic-warning.policy';

export function buildRiskAndRoadmap(profile:Row,plan:Row|null) {
  const academic=profile.academic;
  const warning=academic?.academicWarning??assessAcademicWarning({available:false,gateReasons:['OJT_SEMESTER_UNAVAILABLE'],
    semester:profile.currentSemester??null,status:'REVIEW_REQUIRED',earnedCredits:profile.academicProgress?.credits?.earned??null,
    missingCredits:null,debt:0,maxDebt:null,overdueCredits:null,overdueCourses:[],blockingCourses:null,
    projectedStatus:null,projectedCredits:null,projectedDebt:null,deadline:null});
  const available=!!academic?.earlyWarning?.available&&warning.level!=='INSUFFICIENT_DATA'&&warning.level!=='NOT_APPLICABLE';
  const status=!available?'NOT_AVAILABLE':plan?.status==='READY'?'READY':'DATA_INCOMPLETE';
  const horizon=academic?.academicWarning?.evidence?.horizon;
  const items=status==='READY'?plan!.items.map((item:Row)=>{
    const candidate=horizon?.recovery?.items?.find((r:Row)=>r.courseId===item.courseId);
    return {...item,stage:item.canPlan?'PRIORITIZE_NOW':'AFTER_PREREQUISITES',
      earliestPeriodId:candidate?.periodId??null,earliestSemester:candidate?.semester??null,
      feasibility:candidate?'CONDITIONAL':'NOT_SCHEDULED_BEFORE_DEADLINE'};
  }):[];
  return {
    status:warning.level==='NOT_APPLICABLE'?'NOT_APPLICABLE':available?'ASSESSED':'INSUFFICIENT_DATA',
    student:{id:profile.id,fullName:profile.fullName,studentCode:profile.studentCode,currentSemester:profile.currentSemester??null,actualSemester:profile.actualSemester??null},
    ojtSemesterId:profile.ojtSemesterId??null,
    ojtProgress:academic?.ojtProgress??null,
    eligibilityStatus:academic?.currentEligibility?.status??'REVIEW_REQUIRED',
    risk:{...warning,label:({LOW:'Thấp',MEDIUM:'Trung bình',HIGH:'Cao',INSUFFICIENT_DATA:'Chưa đủ dữ liệu',NOT_APPLICABLE:'Không áp dụng'} as Record<string,string>)[warning.level],
      target:'OJT_READINESS',method:'ACADEMIC_RULES',isAiPrediction:false,riskScore:null},
    roadmap:{status,basedOnRiskLevel:warning.level,targetSemester:OJT_ROADMAP_TARGET_SEMESTER,
      objective:academic?.ojtProgress?.label??(warning.level==='LOW'?'Duy trì tiến độ và chuẩn bị điều kiện OJT.':'Khắc phục các nguyên nhân rủi ro và hoàn thành điều kiện OJT.'),
      message:!available?(warning.reasons.map((r:Row)=>r.message).join(' ')||'Chưa đủ dữ liệu hợp lệ để đánh giá rủi ro và đề xuất lộ trình.'):
        plan?.message??'Cần đối soát chương trình và điều kiện tiên quyết trước khi đề xuất môn học.',
      actions:warning.actions,items,
      limitations:['Thứ tự ưu tiên dựa trên chương trình và điều kiện tiên quyết hiện tại; chưa phải lịch đăng ký theo học kỳ.',
        'Cần kiểm tra lịch mở lớp, giới hạn tín chỉ và thời hạn xét với nhà trường.',
        'Các môn trong cùng nhóm lựa chọn là phương án thay thế, không bắt buộc học tất cả và không được cộng tín chỉ nhiều lần.',
        'Đề xuất không thay đổi điểm, đăng ký môn hoặc kết quả xét OJT chính thức.'],
    },
  };
}
