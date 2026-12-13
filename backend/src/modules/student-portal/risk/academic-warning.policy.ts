import type { OjtHorizon } from './ojt-horizon.policy';
import type { RiskContext } from './ojt-risk-context.service';

export const OJT_TARGET_SEMESTER=6;
export const SEMESTER_FIVE_HIGH_RISK_CREDIT_GAP=6;
export type WarningLevel='LOW'|'MEDIUM'|'HIGH'|'INSUFFICIENT_DATA';
type ProgressAttempt={courseId?:unknown;status?:unknown;attemptNumber?:unknown;periodStartDate?:unknown;id?:unknown};

// Old unfinished attempts must not make a completed or withdrawn course look active.
export function latestInProgressCourses<T extends ProgressAttempt>(attempts:readonly T[]):T[] {
 const latest=new Map<number,T>();
 const time=(attempt:ProgressAttempt)=>{const value=Date.parse(String(attempt.periodStartDate??''));return Number.isFinite(value)?value:-Infinity;};
 const compare=(a:ProgressAttempt,b:ProgressAttempt)=>Number(a.attemptNumber??1)-Number(b.attemptNumber??1)||time(a)-time(b)||Number(a.id??0)-Number(b.id??0);
 for(const attempt of attempts){
   if(typeof attempt.courseId!=='number'||!Number.isInteger(attempt.courseId)||attempt.courseId<1)continue;
   const previous=latest.get(attempt.courseId);
   if(!previous||compare(attempt,previous)>0)latest.set(attempt.courseId,attempt);
 }
 return [...latest.values()].filter(attempt=>attempt.status==='IN_PROGRESS');
}

export function countInProgressCourses(attempts:readonly ProgressAttempt[]):number {
 return latestInProgressCourses(attempts).length;
}

type Input={available:boolean;gateReasons:string[];semester:number|null;status:string;
 inProgressCourseCount?:number;
 earnedCredits:number|null;missingCredits:number|null;debt:number;maxDebt:number|null;
 overdueCredits:number|null;overdueCourses:string[];blockingCourses:string[]|null;
 projectedStatus:string|null;projectedCredits:number|null;projectedDebt:number|null;
 deadline:string|null;now?:Date;context?:RiskContext;horizon?:OjtHorizon};

export function assessAcademicWarning(input:Input){
 const now=input.now??new Date(),context=input.context,horizon=input.horizon;
 const stage=context?.curriculumSemester??input.semester,actual=context?.actualSemester??null;
 const delay=stage!==null&&actual!==null?Math.max(0,stage-actual):null;
 const completed=context?.hasPassedOjt202===true,deadline=context?.deadline??input.deadline;
 const validDeadline=!!deadline&&Number.isFinite(Date.parse(deadline));
 const shortfall=(input.missingCredits??0)>0,excessDebt=input.maxDebt!==null&&input.debt>input.maxDebt;
 const blocked=!!input.blockingCourses?.length||!!horizon?.blocked.length;
 const issues=[...new Set([...(context?.issues??['RISK_CONTEXT_UNAVAILABLE']),...(horizon?.issues??['HORIZON_UNAVAILABLE']),...input.gateReasons])];
 // Missing dates/calendar data cannot establish that recovery is impossible.
 const impossible=validDeadline&&horizon?.available&&!horizon.timingUnknown&&!context?.issues.length
   &&horizon.recovery.feasibility==='IMPOSSIBLE'&&horizon.enrolled.status!=='ELIGIBLE';
 const recoverable=horizon?.available&&horizon.recovery.feasibility==='CONDITIONAL';
 const obstacleCount=[shortfall,excessDebt,(delay??0)>0,blocked,(input.overdueCredits??0)>0,!!horizon?.timingUnknown,!!horizon?.lateCourses.length].filter(Boolean).length;
 const reasons:{code:string;message:string}[]=[],actions:string[]=[];
 const reason=(code:string,message:string)=>reasons.push({code,message});
 let level:WarningLevel;
 if(completed){
   level='LOW';reason('OJT202_COMPLETED','Congratulations! Bạn đã PASSED OJT202 ở lần học mới nhất và hoàn thành học phần OJT.');
 }else if(!input.available||input.gateReasons.length||!context?.rule||stage===null||actual===null||!['ELIGIBLE','NOT_ELIGIBLE'].includes(input.status)){
   level='INSUFFICIENT_DATA';reason('ACADEMIC_DATA_REQUIRED','Cần đủ kỳ chương trình, kỳ thực tế, tín chỉ và cấu hình điều kiện OJT trước khi phân mức.');
   actions.push('Liên hệ Phòng Đào tạo để đối soát dữ liệu học vụ và lịch học.');
 }else if(input.status==='ELIGIBLE'){
   level='LOW';reason('L01','Kết quả học tập thực tế hiện đáp ứng đầy đủ điều kiện OJT.');
   if((delay??0)>0)reason('L06','Sinh viên chậm kỳ nhưng đã đáp ứng điều kiện OJT; không tăng rủi ro chỉ vì chậm tiến độ.');
 // Specific semester-5 rules take priority over general deadline/projection rules.
 }else if(stage===5&&shortfall&&(input.inProgressCourseCount??0)>0){
   level='MEDIUM';reason('M07',`Kỳ 5 còn ${input.inProgressCourseCount} môn đang học có tính tín chỉ xét OJT. Cần chờ kết quả các môn này.`);
 }else if(stage===5&&input.inProgressCourseCount===0&&(input.missingCredits??0)>=SEMESTER_FIVE_HIGH_RISK_CREDIT_GAP){
   level='HIGH';reason('H08',`Kỳ 5 không còn môn đang học có tính tín chỉ xét OJT và còn thiếu ${input.missingCredits} tín chỉ, từ ${SEMESTER_FIVE_HIGH_RISK_CREDIT_GAP} tín chỉ trở lên so với ngưỡng OJT.`);
 }else if(validDeadline&&Date.parse(deadline!)<=now.getTime()){
   level='HIGH';reason('H01','Đã hết hạn xét nhưng kết quả thực tế chưa đáp ứng điều kiện OJT.');
 }else if(stage>=OJT_TARGET_SEMESTER){
   level='HIGH';reason('H02','Đã đến kỳ chương trình 6 đi OJT nhưng vẫn chưa đáp ứng điều kiện đúng hạn.');
 }else if(impossible){
   level='HIGH';
   if(shortfall)reason('H03','Thiếu tín chỉ vượt khả năng học bổ sung trước hạn xét OJT.');
   if(excessDebt)reason('H04','Vượt giới hạn môn nợ và không thể học lại kịp trước hạn.');
   if((delay??0)>0)reason('H05','Chậm kỳ và không còn khả năng khắc phục đúng hạn OJT.');
   if(blocked)reason('H06','Chuỗi môn tiên quyết khiến sinh viên không thể đáp ứng điều kiện OJT đúng hạn.');
   if(horizon?.lateCourses.length&&horizon.includingLate.status==='ELIGIBLE')reason('H07','Những môn cần để đủ điều kiện chỉ có thể hoàn thành sau hạn xét OJT.');
   if(stage===5&&shortfall)reason('H08','Kỳ 5 còn thiếu tín chỉ và không còn cơ hội học bổ sung trước hạn.');
   if(stage>=2&&stage<=3)reason('H09','Đang ở kỳ 2–3 nhưng lịch và chuỗi tiên quyết đã cho thấy không thể đáp ứng điều kiện đúng hạn.');
   if(shortfall&&excessDebt)reason('H10','Đồng thời thiếu tín chỉ và vượt giới hạn môn nợ, không còn phương án khắc phục đúng hạn.');
   if(!reasons.length)reason('RECOVERY_IMPOSSIBLE','Phương án bù lạc quan vẫn không đáp ứng điều kiện trước hạn.');
 }else if(stage===5||input.debt>0||(delay??0)>0||(input.overdueCredits??0)>0||blocked||!horizon?.available
   ||horizon.scheduled.status!=='ELIGIBLE'||horizon.timingUnknown||context.remainingByDeadline===0||context.issues.length>0){
   level='MEDIUM';
   if(shortfall)reason('M01','Còn thiếu tín chỉ; cần thực hiện và xác nhận kế hoạch học bổ sung trước hạn.');
   if(excessDebt)reason('M02',recoverable?'Vượt giới hạn môn nợ nhưng còn phương án học lại đúng hạn.':'Vượt giới hạn môn nợ; cần xác nhận lịch học lại để đánh giá khả năng khắc phục.');
   if(delay===1)reason('M03','Chậm 1 kỳ nhưng chưa có bằng chứng không thể khắc phục trước kỳ OJT.');
   if((delay??0)>=2)reason('M04',`Chậm ${delay} kỳ; cần theo dõi và xác nhận phương án khắc phục đúng hạn.`);
   if(blocked)reason('M05','Có môn tiên quyết chưa đạt cần xử lý trước kỳ OJT.');
   if(input.debt>0&&horizon&&horizon.enrolled.failedCourseCount<input.debt&&(input.maxDebt===null||horizon.enrolled.failedCourseCount<=input.maxDebt))reason('M06','Nếu đạt các môn đang học lại, số môn nợ dự kiến giảm về mức cho phép; cần chờ kết quả thực tế.');
   if(stage===5&&horizon?.enrolled.status==='ELIGIBLE')reason('M07','Kỳ 5 đang chờ kết quả học tập để đủ điều kiện OJT.');
   if(horizon?.scheduled.status!=='ELIGIBLE'&&recoverable)reason('M08','Lộ trình hiện tại chưa đủ tín chỉ nhưng có phương án học bổ sung khả thi có điều kiện.');
   if(obstacleCount>=2)reason('M09','Có nhiều trở ngại học tập; chưa có bằng chứng hết khả năng khắc phục, cần xác nhận kế hoạch đúng hạn.');
   if(!reasons.length)reason('PLAN_FOLLOW_UP','Cần xác nhận lịch học, tiên quyết và thời điểm có kết quả trước hạn OJT.');
 }else{
   level='LOW';
   if(stage>=2&&stage<=4&&delay===0)reason('L02','Kỳ 2–4 đang học đúng tiến độ và lộ trình dự kiến đáp ứng điều kiện OJT.');
   if(shortfall)reason('L03','Tín chỉ hiện tại chưa đủ nhưng các môn còn lại theo lộ trình có thể đáp ứng điều kiện trước kỳ 6.');
   reason('L04','Không có môn nợ hoặc trở ngại tiên quyết đáng kể ảnh hưởng đến khả năng tham gia OJT.');
   if(actual>stage)reason('L05','Sinh viên vượt tiến độ và lộ trình dự kiến đủ điều kiện OJT.');
 }
 if(!completed){
   if(delay!==null)reason('STUDY_PACE',delay>0?`Kỳ thực tế ${actual}, kỳ chương trình ${stage}: chậm ${delay} kỳ.`:actual!==null&&stage!==null&&actual>stage?'Kỳ thực tế cao hơn kỳ chương trình: đang vượt tiến độ.':'Kỳ thực tế phù hợp kỳ chương trình dự kiến.');
   if(horizon?.available)reason('PROJECTED_REQUIREMENTS',`Kịch bản theo lộ trình: ${horizon.scheduled.earnedCredits} tín chỉ, ${horizon.scheduled.failedCourseCount} môn nợ; đây chưa phải kết quả thực tế.`);
   if(shortfall)reason('CREDIT_SHORTFALL',`Còn thiếu ${input.missingCredits} tín chỉ so với ngưỡng OJT.`);
   if(excessDebt)reason('EXCESS_DEBT',`Có ${input.debt} môn nợ, vượt giới hạn ${input.maxDebt} môn.`);
   if(level!=='INSUFFICIENT_DATA'){
     if(input.debt>0)actions.push(`Lập kế hoạch xử lý ${input.debt} môn nợ; môn đang học lại vẫn còn nợ đến khi có kết quả đạt.`);
     if(blocked)actions.push('Ưu tiên môn tiên quyết và kiểm tra các môn bị chặn trong lộ trình.');
     actions.push(level==='HIGH'?'Trao đổi với Phòng Đào tạo về kế hoạch khắc phục hoặc điều chỉnh kỳ OJT mục tiêu.':'Theo dõi kết quả, xác nhận lớp mở và ngày chốt điểm trước hạn xét OJT.');
   }
 }
 return {level,label:completed?'Đã hoàn thành OJT':{LOW:'Thấp',MEDIUM:'Trung bình',HIGH:'Cao',INSUFFICIENT_DATA:'Chưa đủ dữ liệu'}[level],
   completed,method:'ACADEMIC_RULES',policyVersion:'ACADEMIC_RULES_V6',isAiPrediction:false,riskScore:null,reasons,actions,
   limitations:completed?[]:horizon?.limitations??['Chưa đủ lịch học để xác nhận khả năng hoàn thành trước hạn OJT.'],computedAt:now.toISOString(),
   evidence:{ojtTargetSemester:OJT_TARGET_SEMESTER,currentSemester:stage,actualSemester:actual,expectedActualSemester:stage,delayedSemesters:delay,
     inProgressCourseCount:input.inProgressCourseCount??null,semesterFiveHighRiskCreditGap:SEMESTER_FIVE_HIGH_RISK_CREDIT_GAP,
     progressStatus:context?.progressStatus??'UNKNOWN',remainingByCurriculum:context?.remainingByCurriculum??null,remainingByDeadline:context?.remainingByDeadline??null,ojtSemesterId:context?.ojtSemesterId??null,
     rule:context?.rule?{id:context.rule.RuleSetID,version:context.rule.Version,minCredits:Number(context.rule.MinCredits),maxUnpassedCourses:context.rule.MaxUnpassedCourses,ojtSemesterId:context.rule.OJTSemesterID}:null,
     earnedCredits:input.earnedCredits,missingCredits:input.missingCredits,failedCourseCount:input.debt,maxUnpassedCourses:input.maxDebt,
     overdueCredits:input.overdueCredits,overdueCourses:input.overdueCourses,blockingCourses:input.blockingCourses,monitoringGateReasons:issues,horizon:horizon??null,
     scenario:{assumption:'ALL_CURRENT_COURSES_PASSED',status:input.projectedStatus,earnedCredits:input.projectedCredits,failedCourseCount:input.projectedDebt},
     assessmentDeadline:validDeadline?deadline:null,daysUntilAssessment:validDeadline?Math.ceil((Date.parse(deadline!)-now.getTime())/86400000):null}};
}
