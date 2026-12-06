import type { OjtHorizon } from './ojt-horizon.policy';
import type { RiskContext } from './ojt-risk-context.service';
import { PASSED_OJT202_REASON } from '../../eligibility/official-results/frontend-results.repository';

export type WarningLevel='LOW'|'MEDIUM'|'HIGH'|'INSUFFICIENT_DATA'|'NOT_APPLICABLE';

type Input={available:boolean;gateReasons:string[];semester:number|null;status:string;hasStudiedOjt202?:boolean;
 earnedCredits:number|null;missingCredits:number|null;debt:number;maxDebt:number|null;
 overdueCredits:number|null;overdueCourses:string[];blockingCourses:string[]|null;
 projectedStatus:string|null;projectedCredits:number|null;projectedDebt:number|null;
 deadline:string|null;now?:Date;context?:RiskContext;horizon?:OjtHorizon};

export function assessAcademicWarning(input:Input){
 const now=input.now??new Date(),context=input.context,horizon=input.horizon;
 const deadline=context?.deadline??input.deadline;
 const expectedSemester=context?.expectedActualSemester??null;
 const lateOjt=input.hasStudiedOjt202===false&&expectedSemester!==null&&expectedSemester>=7;
 const reasons:{code:string;message:string}[]=[],actions:string[]=[];
 const reason=(code:string,message:string)=>reasons.push({code,message});
 let level:WarningLevel='INSUFFICIENT_DATA';
 const issues=[...(context?.issues??['RISK_CONTEXT_UNAVAILABLE']),...(horizon?.issues??['HORIZON_UNAVAILABLE']),...input.gateReasons];
 if(context?.hasPassedOjt202){
   level='NOT_APPLICABLE';
   reason('OJT202_ALREADY_PASSED',PASSED_OJT202_REASON);
 }else if(lateOjt){
   level='HIGH';
   reason('OJT202_NOT_STARTED_ON_TIME',`Trễ OJT: Theo lịch học tính từ kỳ nhập học đầu tiên, bạn đã đến kỳ ${expectedSemester} nhưng chưa học OJT202.`);
   actions.push('Liên hệ Phòng Đào tạo để xác nhận kế hoạch tham gia OJT và thời điểm đăng ký OJT202.');
 }else if(input.semester!==null&&input.semester>=6){
   level='NOT_APPLICABLE';
   reason('OJT_CONDITION_NOT_APPLICABLE','Từ kỳ chương trình 6, không áp dụng xét điều kiện OJT.');
 }else if(!input.available||input.gateReasons.length||!context?.rule){
   const messages:Record<string,string>={ACTUAL_SEMESTER_STALE:'Kỳ thực tế chưa đồng bộ với lịch học; cần Phòng Đào tạo cập nhật.',
    ACTUAL_SEMESTER_UNAVAILABLE:'Chưa có kỳ thực tế hợp lệ.',OJT_RULE_INVALID:'Chưa có điều kiện OJT hợp lệ được công bố cho kỳ mục tiêu.',
    ASSESSMENT_DEADLINE_UNAVAILABLE:'Chưa có hạn xét OJT hợp lệ cho kỳ mục tiêu.',OJT_TARGET_UNAVAILABLE:'Chưa xác định được kỳ OJT mục tiêu.',
    PREREQUISITES_NOT_REVIEWED:'Chương trình chưa xác nhận dữ liệu tiên quyết.'};
   for(const code of [...new Set(issues)])reason(code,messages[code]??'Cần đối soát dữ liệu học vụ, lịch học hoặc lộ trình trước khi đánh giá.');
   actions.push('Liên hệ Phòng Đào tạo để cập nhật dữ liệu và cấu hình kỳ OJT mục tiêu.');
 }else if(input.status==='ELIGIBLE'){
   level='LOW';reason('CURRENT_REQUIREMENTS_MET','Kết quả thực tế hiện đáp ứng điều kiện OJT đang áp dụng.');
 }else if(deadline&&Date.parse(deadline)<=now.getTime()){
   level='HIGH';reason('ASSESSMENT_DEADLINE_PASSED','Đã đến hạn xét OJT nhưng kết quả thực tế chưa đáp ứng điều kiện.');
 }else if(deadline&&horizon?.available&&horizon.recovery.feasibility==='IMPOSSIBLE'&&horizon.enrolled.status!=='ELIGIBLE'){
   level='HIGH';reason('CANNOT_RECOVER_BEFORE_DEADLINE','Ngay cả giới hạn bù lạc quan theo lịch và chuỗi tiên quyết cũng không đáp ứng điều kiện OJT trước hạn.');
 }else if(input.debt>0||(context?.delayedSemesters??0)>0||(input.overdueCredits??0)>0
   ||input.blockingCourses?.length||horizon?.scheduled.status!=='ELIGIBLE'
   ||horizon.timingUnknown||context?.remainingByDeadline===0){
   level='MEDIUM';reason('RECOVERY_OR_RESULTS_FOLLOW_UP','Còn môn nợ, chậm tiến độ hoặc cần xác nhận kế hoạch học và thời điểm có kết quả trước hạn OJT.');
 }else{
   level='LOW';reason('ON_TRACK_FOR_CURRENT_STAGE','Tiến độ hiện tại và kịch bản theo lộ trình có khả năng đáp ứng điều kiện OJT; tiếp tục theo dõi kết quả.');
 }
 if(context&&!lateOjt&&level!=='NOT_APPLICABLE'){
   if(context.delayedSemesters!==null)reason('STUDY_PACE',context.progressStatus==='DELAYED'?`Chậm ${context.delayedSemesters} kỳ so với lộ trình; mức rủi ro còn xét tín chỉ, môn nợ và khả năng hoàn thành trước hạn.`:context.progressStatus==='AHEAD'?'Kỳ thực tế ít hơn kỳ theo lộ trình: đang vượt tiến độ.':'Kỳ thực tế phù hợp lộ trình.');
   if(context.remainingByDeadline!==null)reason('REMAINING_STUDY_TIME',`Còn ${context.remainingByDeadline} kỳ tiếp theo trong lịch trước hạn mục tiêu; còn ${context.remainingByCurriculum??'chưa xác định'} kỳ theo lộ trình đến hết kỳ 5.`);
 }
 if(horizon?.available&&level!=='NOT_APPLICABLE'){
   reason('PROJECTED_REQUIREMENTS',`Kịch bản theo lộ trình: ${horizon.scheduled.earnedCredits} tín chỉ, ${horizon.scheduled.failedCourseCount} môn nợ. Đây là kết quả dự kiến, không thay thế kết quả thực tế.`);
   if(horizon.lateCourses.length)reason('RESULTS_AFTER_DEADLINE',`${horizon.lateCourses.length} môn đang học kết thúc sau hạn xét, không dùng để bù điều kiện trước hạn.`);
 }
 if(level!=='NOT_APPLICABLE'&&input.missingCredits!==null&&input.missingCredits>0)reason('CREDIT_SHORTFALL',`Kết quả thực tế còn thiếu ${input.missingCredits} tín chỉ so với điều kiện OJT đang áp dụng.`);
 if(level!=='NOT_APPLICABLE'&&input.maxDebt!==null&&input.debt>input.maxDebt)reason('EXCESS_DEBT',`Có ${input.debt} môn nợ, vượt mức cho phép ${input.maxDebt} môn.`);
 if(!lateOjt&&level!=='INSUFFICIENT_DATA'&&level!=='NOT_APPLICABLE'){
   if(input.debt>0)actions.push(`Lập kế hoạch xử lý ${input.debt} môn nợ; môn đang học lại vẫn là môn nợ đến khi có kết quả đạt.`);
   if(input.blockingCourses?.length||horizon?.blocked.length)actions.push('Ưu tiên môn tiên quyết và kiểm tra chuỗi môn bị chặn trong lộ trình đề xuất.');
   actions.push(level==='HIGH'?'Trao đổi với Phòng Đào tạo về kế hoạch bù hoặc điều chỉnh kỳ OJT mục tiêu.':'Theo dõi kết quả và xác nhận lịch mở lớp, tải tín chỉ, ngày chốt điểm trước hạn xét.');
 }
 return {level,label:context?.hasPassedOjt202?'Đã đạt OJT202':{LOW:'Thấp',MEDIUM:'Trung bình',HIGH:'Cao',INSUFFICIENT_DATA:'Chưa đủ dữ liệu',NOT_APPLICABLE:'Không áp dụng'}[level],
  method:'ACADEMIC_RULES',policyVersion:'ACADEMIC_RULES_V4',isAiPrediction:false,riskScore:null,reasons,actions,
  limitations:horizon?.limitations??['Chưa đủ dữ liệu để dự kiến khả năng hoàn thành trước hạn OJT.'],computedAt:now.toISOString(),
  evidence:{currentSemester:context?.curriculumSemester??input.semester,actualSemester:context?.actualSemester??null,
   expectedActualSemester:context?.expectedActualSemester??null,delayedSemesters:context?.delayedSemesters??null,
   progressStatus:context?.progressStatus??'UNKNOWN',remainingByCurriculum:context?.remainingByCurriculum??null,
   remainingByDeadline:context?.remainingByDeadline??null,ojtSemesterId:context?.ojtSemesterId??null,
   rule:context?.rule?{id:context.rule.RuleSetID,version:context.rule.Version,minCredits:Number(context.rule.MinCredits),maxUnpassedCourses:context.rule.MaxUnpassedCourses,ojtSemesterId:context.rule.OJTSemesterID}:null,
   earnedCredits:input.earnedCredits,missingCredits:input.missingCredits,failedCourseCount:input.debt,maxUnpassedCourses:input.maxDebt,
   overdueCredits:input.overdueCredits,overdueCourses:input.overdueCourses,blockingCourses:input.blockingCourses,
   monitoringGateReasons:issues,horizon:horizon??null,
   scenario:{assumption:'ALL_CURRENT_COURSES_PASSED',status:input.projectedStatus,earnedCredits:input.projectedCredits,failedCourseCount:input.projectedDebt},
   assessmentDeadline:deadline,daysUntilAssessment:deadline?Math.ceil((Date.parse(deadline)-now.getTime())/86400000):null}};
}
