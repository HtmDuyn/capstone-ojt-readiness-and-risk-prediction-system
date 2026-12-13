import { evaluateEligibility } from '../../eligibility/checks/eligibility.service';
import { progressFromData,type AcademicProgressData } from '../../students/progress/academic-progress';
import { countsForOjtRoadmap,countPassedPrerequisites,isOjtRoadmapSemester } from '../planning/course-plan.policy';
import type { Row } from '../student-context.service';
import { latestInProgressCourses } from './academic-warning.policy';
import type { RiskContext } from './ojt-risk-context.service';

export function projectOjtHorizon(source:AcademicProgressData,context:RiskContext,groups:Row[]) {
  const progress=progressFromData(source,false,false),issues:string[]=[];
  const aliases=new Map<number,number>(source.aliases.map(a=>[a.SourceCourseID,a.TargetCourseID]));
  const canonical=(id:number)=>{const seen=new Set<number>();while(aliases.has(id)){if(seen.has(id))return -1;seen.add(id);id=aliases.get(id)!;}return id;};
  if(!progress.credits.completeConfiguration)issues.push('ACADEMIC_DATA_INVALID');
  if(!source.program?.PrerequisitesReviewed)issues.push('PREREQUISITES_NOT_REVIEWED');
  const creditRequirements=progress.requirements.filter(countsForOjtRoadmap)
    .map(r=>({...r,semester:source.courses.find(c=>c.ProgramCourseID===r.id)?.RecommendedSemester}));
  if(creditRequirements.some(r=>!Number.isInteger(r.semester)||r.semester<0))issues.push('PATHWAY_SEMESTER_MISSING');
  const requirements:Row[]=creditRequirements.filter(r=>isOjtRoadmapSemester(r.semester));
  const requirementIds=new Set(requirements.map(r=>r.id));
  const roadmapGroups=groups.filter(g=>requirementIds.has(g.requirementId));
  if(roadmapGroups.some(g=>!Number.isInteger(g.minimumPassed)||g.minimumPassed<1
    ||new Set<number>(g.courseIds.map(canonical)).size<g.minimumPassed))issues.push('PREREQUISITE_GROUP_INVALID');
  // Mandatory cycles are invalid configuration rather than student failure.
  const edges=new Map<number,number[]>();
  for(const r of requirements)for(const choice of r.choices){
    const dependencies=roadmapGroups.filter(g=>g.requirementId===r.id&&g.minimumPassed===new Set(g.courseIds.map(canonical)).size)
      .flatMap(g=>g.courseIds.map(canonical));
    edges.set(canonical(choice),dependencies);
  }
  const visiting=new Set<number>(),visited=new Set<number>();
  const cycle=(id:number):boolean=>{
    if(visiting.has(id))return true;if(visited.has(id))return false;
    visiting.add(id);
    if((edges.get(id)??[]).some(cycle))return true;
    visiting.delete(id);visited.add(id);return false;
  };
  if([...edges.keys()].some(cycle))issues.push('PREREQUISITE_CYCLE');
  const actual=evaluateEligibility({student:{StudentID:source.studentId,Status:'ACTIVE',AccountStatus:'ACTIVE'},
    semester:{OJTSemesterID:context.ojtSemesterId},rule:context.rule,progress,attempts:source.attempts,aliases:source.aliases});
  const failed=new Set<number>(actual.unpassedCourses.map(c=>c.courseId));
  const passed=new Set(source.attempts.filter(a=>['PASSED','RECOGNIZED'].includes(a.status)).map(a=>canonical(a.courseId)));
  const roadmapCourseIds=new Set(requirements.flatMap(r=>r.choices.map(canonical)));
  const roadmapAttempts=source.attempts.filter(a=>roadmapCourseIds.has(canonical(a.courseId)));
  const inProgress=latestInProgressCourses(roadmapAttempts).filter(a=>!passed.has(canonical(a.courseId)));
  const enrolledSet=new Set(inProgress);
  const deadline=context.deadline?Date.parse(context.deadline):null;
  const date=(value:unknown)=>value?new Date(value as string).getTime():NaN;
  const endDate=(attempt:Row)=>attempt.periodEndDate?date(attempt.periodEndDate):NaN;
  const lateCourses=inProgress.filter(a=>deadline!==null&&endDate(a)>deadline).map(a=>canonical(a.courseId));
  const timingUnknown=inProgress.some(a=>!Number.isFinite(endDate(a)));
  const projection=(attempts:typeof source.attempts,capSlots=true)=>{
    const projectedProgress=progressFromData({...source,attempts},false,false);
    // History may contain alternative courses. A scheduled curriculum slot earns credits once.
    const newCredits=projectedProgress.requirements.filter(r=>r.completed&&!r.excludedFromOjtCredits
      && !progress.requirements.find(old=>old.id===r.id)?.completed).reduce((sum,r)=>sum+(r.credits??0),0);
    const capped=capSlots?Math.min(projectedProgress.credits.historyOjtEarned??0,actual.earnedCredits+newCredits):projectedProgress.credits.historyOjtEarned;
    const result=evaluateEligibility({student:{StudentID:source.studentId,Status:'ACTIVE',AccountStatus:'ACTIVE'},
      semester:{OJTSemesterID:context.ojtSemesterId},rule:context.rule,
      progress:{...projectedProgress,credits:{...projectedProgress.credits,historyOjtEarned:capped}},attempts,aliases:source.aliases});
    return {status:result.status,earnedCredits:result.earnedCredits,missingCredits:result.missingCredits,
      failedCourseCount:result.unpassedCourseCount};
  };
  const enrolledAttempts=source.attempts.map(a=>enrolledSet.has(a)&&!lateCourses.includes(canonical(a.courseId))?{...a,status:'RECOGNIZED'}:a);
  const enrolled=projection(enrolledAttempts,false);
  const includingLate=projection(source.attempts.map(a=>enrolledSet.has(a)?{...a,status:'RECOGNIZED'}:a),false);
  const simulate=(recovery:boolean)=>{
    const achieved=new Set(passed),attempts=[...source.attempts];
    const scheduled=new Set<number>();
    const items:{requirementId:number;courseId:number;semester:number;periodId:number;action:string;basis:string}[]=[];
    const canStudy=(id:number)=>!achieved.has(id)&&(!failed.has(id)||recovery)
      && !inProgress.some(a=>canonical(a.courseId)===id);
    for(const period of context.periods){
      if(!isOjtRoadmapSemester(period.semester))continue;
      if(deadline!==null&&date(period.endDate+'T00:00:00+07:00')>deadline)continue;
      const pending=new Set<number>();
      // Enrolled subjects are counted only in their recorded result period.
      for(const a of inProgress){
        const id=canonical(a.courseId),end=endDate(a);
        if(lateCourses.includes(id))continue;
        if((Number.isFinite(end)||recovery)&&(!Number.isFinite(end)||end<=date(period.endDate+'T23:59:59+07:00'))&&!achieved.has(id))pending.add(id);
      }
      for(const r of requirements){
        if(r.completed)continue;
        // The recovery bound allows earlier extra study; it is never reported as an enrollment.
        if(!recovery&&r.semester>period.semester)continue;
        if(!recovery&&date(period.startDate+'T00:00:00+07:00')<=Date.parse(context.referenceDate))continue;
        const prerequisites=roadmapGroups.filter(g=>g.requirementId===r.id);
        if(!prerequisites.every(g=>countPassedPrerequisites(g,achieved,canonical)>=g.minimumPassed))continue;
        for(const choice of r.choices){
          const id=canonical(choice);
          if(id<=0||scheduled.has(id)||!canStudy(id))continue;
          pending.add(id);scheduled.add(id);
          items.push({requirementId:r.id,courseId:id,semester:period.semester,periodId:period.id,
            action:failed.has(id)?'RETAKE':'STUDY',basis:recovery?'RECOVERY_CANDIDATE':'CURRICULUM_SCENARIO'});
        }
      }
      for(const id of pending){
        achieved.add(id);
        attempts.push({id:-id,courseId:id,status:'RECOGNIZED',attemptNumber:1} as typeof attempts[number]);
      }
    }
    return {...projection(attempts),items};
  };
  const scheduled=simulate(false),recovery=simulate(true);
  const blocked=requirements.filter(r=>!r.completed
    && !recovery.items.some(i=>i.requirementId===r.id)&&!r.choices.some((id:number)=>passed.has(canonical(id))))
    .map(r=>({requirementId:r.id,courseCode:r.courseCode,credits:r.credits}));
  return {available:issues.length===0,issues,actual:{status:actual.status,earnedCredits:actual.earnedCredits,
    missingCredits:actual.missingCredits,failedCourseCount:actual.unpassedCourseCount},enrolled,scheduled,
    recovery:{...recovery,kind:'OPTIMISTIC_BOUND' as const,feasibility:issues.length?'UNKNOWN':recovery.status==='ELIGIBLE'?'CONDITIONAL':'IMPOSSIBLE'},
    lateCourses,timingUnknown,blocked,includingLate,inProgressCourseCount:new Set(inProgress.map(a=>canonical(a.courseId))).size,
    limitations:['Kịch bản dự kiến giả định đạt môn đang học và môn theo lộ trình; chưa phải kết quả thực tế.',
      'Phương án bù là giới hạn lạc quan theo chuỗi tiên quyết, chưa xác nhận lớp mở, tải tín chỉ hoặc ngày công bố điểm; không phải đăng ký học lại.',
      'Ngày kết thúc học kỳ chỉ là mốc sớm nhất có thể hoàn thành, không thay thế ngày chốt điểm.']};
}

export type OjtHorizon=ReturnType<typeof projectOjtHorizon>;
