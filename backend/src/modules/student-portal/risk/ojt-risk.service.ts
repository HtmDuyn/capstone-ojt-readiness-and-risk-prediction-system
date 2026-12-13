import { isOjtRoadmapClosed, OJT_ROADMAP_TARGET_SEMESTER } from '../planning/course-plan.policy';
import type { Row } from '../student-context.service';
import { assessAcademicWarning } from './academic-warning.policy';

type Warning = ReturnType<typeof assessAcademicWarning>;

function roadmapAdvice(warning: Warning, eligibilityStatus: string | undefined, hasCandidate: boolean) {
  const { earnedCredits, missingCredits, failedCourseCount, maxUnpassedCourses, rule, horizon, assessmentDeadline } = warning.evidence;
  if (eligibilityStatus === 'ELIGIBLE') return {
    objective: 'Bạn đã đáp ứng điều kiện học vụ để xét OJT.',
    actions: ['Theo dõi kết quả xét chính thức và thông báo đăng ký thực tập của nhà trường.'],
  };

  const missing = missingCredits ?? 0;
  const excess = maxUnpassedCourses == null ? 0 : Math.max(0, failedCourseCount - maxUnpassedCourses);
  const gaps = [
    missing > 0 ? `Bạn có ${earnedCredits ?? '–'}/${rule?.minCredits ?? '–'} tín chỉ xét OJT và còn thiếu ${missing} tín chỉ.` : '',
    excess > 0 ? `Bạn có ${failedCourseCount} môn chưa đạt, vượt giới hạn ${maxUnpassedCourses} môn.` : '',
  ].filter(Boolean);
  const objective = gaps.join(' ') || 'Theo dõi tiến độ học tập để chuẩn bị xét OJT.';
  if (assessmentDeadline && Date.parse(assessmentDeadline) <= Date.parse(warning.computedAt)) return {
    objective,
    actions: ['Đã qua hạn xét hiện tại. Theo dõi thông báo của nhà trường về kết quả và đợt xét tiếp theo.'],
  };
  if (assessmentDeadline && horizon?.enrolled.status === 'ELIGIBLE' && !horizon.timingUnknown && gaps.length) return {
    objective,
    actions: [
      `Ưu tiên hoàn thành các môn đang học. Nếu đạt và điểm được ghi nhận trước hạn, dự kiến bạn có ${horizon.enrolled.earnedCredits} tín chỉ xét OJT${maxUnpassedCourses == null ? '' : ` và còn ${horizon.enrolled.failedCourseCount} môn chưa đạt`}.`,
      'Kiểm tra ngày có điểm trước khi quyết định đăng ký thêm môn.',
    ],
  };

  return {
    objective,
    actions: [
      ...(excess > 0 ? [`Ưu tiên học lại để giảm ít nhất ${excess} môn chưa đạt.`] : []),
      ...(missing > 0 ? [`Tìm môn có tính tín chỉ xét OJT trong kỳ 1–5 để bù ${missing} tín chỉ còn thiếu.`] : []),
      hasCandidate
        ? 'Xem các môn gợi ý bên dưới. Kiểm tra môn cần đạt trước, lịch mở lớp và ngày có điểm trước khi đăng ký.'
        : 'Kiểm tra bảng điểm và lịch học để xác định môn nào có thể hoàn thành trước đợt xét.',
    ],
  };
}

export function buildRiskAndRoadmap(profile:Row,plan:Row|null) {
  const academic=profile.academic;
  const warning: Warning = academic?.academicWarning??assessAcademicWarning({available:false,gateReasons:['OJT_SEMESTER_UNAVAILABLE'],
    semester:profile.currentSemester??null,status:'REVIEW_REQUIRED',earnedCredits:profile.academicProgress?.credits?.earned??null,
    missingCredits:null,debt:0,maxDebt:null,overdueCredits:null,overdueCourses:[],blockingCourses:null,
    projectedStatus:null,projectedCredits:null,projectedDebt:null,deadline:null});
  const completed=warning.completed===true;
  const available=completed||!!academic?.earlyWarning?.available&&warning.level!=='INSUFFICIENT_DATA';
  const semester = warning.evidence.currentSemester ?? profile.currentSemester ?? null;
  const closed = isOjtRoadmapClosed(semester);
  const status=completed?'COMPLETED':closed?'OUT_OF_SCOPE':!available?'NOT_AVAILABLE':plan?.status==='READY'?'READY':'DATA_INCOMPLETE';
  const horizon=warning.evidence.horizon;
  const deadline=warning.evidence.assessmentDeadline;
  const canEstimateTiming=!!deadline&&horizon?.available&&!horizon.timingUnknown&&warning.evidence.monitoringGateReasons.length===0;
  const items=status==='READY'?plan!.items.map((item:Row)=>{
    const candidate=canEstimateTiming?horizon.recovery.items.find(r=>r.courseId===item.courseId):undefined;
    return {...item,stage:item.canPlan?'PRIORITIZE_NOW':'AFTER_PREREQUISITES',
      earliestPeriodId:candidate?.periodId??null,earliestSemester:candidate?.semester??null,
      feasibility:candidate?'CONDITIONAL':canEstimateTiming?'NOT_SCHEDULED_BEFORE_DEADLINE':'UNCONFIRMED'};
  }):[];
  const advice = available && !completed && !closed ? roadmapAdvice(warning, academic?.currentEligibility?.status, items.length > 0) : null;
  return {
    status:completed?'COMPLETED':available?'ASSESSED':'INSUFFICIENT_DATA',
    student:{id:profile.id,fullName:profile.fullName,studentCode:profile.studentCode,currentSemester:semester,actualSemester:profile.actualSemester??null},
    ojtSemesterId:warning.evidence.ojtSemesterId??profile.ojtSemesterId??null,
    risk:{...warning,
      target:'OJT_READINESS',method:'ACADEMIC_RULES',isAiPrediction:false,riskScore:null},
    roadmap:{status,basedOnRiskLevel:warning.level,targetSemester:OJT_ROADMAP_TARGET_SEMESTER,assessmentDeadline:closed?null:deadline,
      objective:completed?'Bạn đã hoàn thành học phần OJT202.':closed?'Đã qua giai đoạn tư vấn lộ trình chuẩn bị OJT.':advice?.objective??'Cần kiểm tra thông tin học vụ.',
      message:completed?'Bảng điểm đã ghi nhận kết quả đạt của học phần OJT202.':closed?`Bạn đang ở kỳ ${semester}. Hệ thống tư vấn môn học đến hết kỳ ${OJT_ROADMAP_TARGET_SEMESTER}. Hãy theo dõi kết quả xét OJT và thông báo thực tập của nhà trường.`:!available?'Chưa đủ dữ liệu học vụ để đề xuất môn. Hãy kiểm tra bảng điểm, học kỳ hiện tại và thông tin xét OJT.':
        plan?.message??'Cần đối soát chương trình và điều kiện tiên quyết trước khi đề xuất môn học.',
      actions:completed||closed?[]:advice?.actions??warning.actions,items,
      limitations:closed?[]:['Thứ tự ưu tiên dựa trên chương trình và điều kiện tiên quyết hiện tại; chưa phải lịch đăng ký theo học kỳ.',
        'Cần kiểm tra lịch mở lớp, giới hạn tín chỉ và thời hạn xét với nhà trường.',
        'Các môn trong cùng nhóm lựa chọn là phương án thay thế, không bắt buộc học tất cả và không được cộng tín chỉ nhiều lần.',
        'Đề xuất không thay đổi điểm, đăng ký môn hoặc kết quả xét OJT chính thức.'],
    },
  };
}
