import { inputError as invalid } from '../../../shared/errors';
import { pagination } from '../../../shared/validation/pagination';
import { positiveId } from '../../../shared/validation/primitives';
import { previewBlockCalendar } from '../../academic/calendar/block-calendar.policy';
import { fingerprint } from '../../eligibility/checks/eligibility.service';
import type { Row } from '../reports/report.service';
import { filters,report } from '../reports/report.service';
import { collectRetakeDemand,planRetakeClasses,RETAKE_CLASS_POLICY } from './retake-class.policy';
import * as retakeRepo from './retake-class.repository';

export async function retakeClassProposals(params:Row){
  const paging=pagination(params,['blockPeriodId','semesterPeriodId','ojtSemesterId','cohortId','programId','majorId','courseId']);
  if((params.blockPeriodId===undefined)===(params.semesterPeriodId===undefined))throw invalid('Provide exactly one of blockPeriodId or semesterPeriodId.',400,'PERIOD_SELECTION_REQUIRED');
  const preview=params.semesterPeriodId!==undefined;
  const periodId=positiveId(preview?params.semesterPeriodId:params.blockPeriodId,preview?'semesterPeriodId':'blockPeriodId');
  const courseId=params.courseId===undefined?null:positiveId(params.courseId,'courseId');
  const cacheable=['ojtSemesterId','programId','cohortId','comboId','groupCode','courseId'].every(key=>params[key]===undefined);
  return retakeRepo.withRetakeSnapshotTransaction(async c=>{
    let block=await retakeRepo.planningPeriod(c,periodId,preview);
    if(!block)throw invalid('Block period not found.',404,'BLOCK_PERIOD_NOT_FOUND');
    let calendarPreview:Row|null=null;
    if(preview){
      if(block.Kind!=='SEMESTER')throw invalid('semesterPeriodId must reference a regular semester.',400,'SEMESTER_REQUIRED');
      if(!['PLANNED','ACTIVE'].includes(block.Status))throw invalid('Select a planned or active semester.',409,'BLOCK_NOT_OPEN_FOR_PLANNING');
      let dates;try{dates=previewBlockCalendar(block.CalendarStart);}catch{throw invalid('Semester start date is invalid.',409,'BLOCK_DATES_INVALID');}
      if(!block.YearStart||dates.mainSemester.startDate<block.YearStart||dates.block.endDate>block.YearEnd||dates.block.endDate>block.CalendarEnd||block.NextSemesterStart&&dates.block.endDate>=block.NextSemesterStart)
        throw invalid('Calculated Block must fit within the selected semester and academic year.',409,'CALCULATED_BLOCK_CONFLICT');
      calendarPreview={...dates,source:'CALCULATED',sourceSemesterId:periodId,storedSemesterEndDate:block.CalendarEnd,
        requiresCalendarReview:false};
      block={...block,AcademicPeriodID:null,ParentPeriodID:periodId,Kind:'BLOCK3',Status:'PLANNED',
        PeriodCode:`${block.PeriodCode}-BLOCK3-PREVIEW`,Name:`Block 3 - ${block.Name}`,StartDate:dates.block.startDate,EndDate:dates.block.endDate};
    }
    if(block.Kind!=='BLOCK3')throw invalid('Select an academic period of kind BLOCK3.',400,'BLOCK3_REQUIRED');
    const parent=block.ParentSemester;
    if(!parent||parent.Kind!=='SEMESTER'||parent.AcademicYearID!==block.AcademicYearID)
      throw invalid('Block 3 must have a valid parent semester.',409,'BLOCK_PARENT_INVALID');
    if(parent.Status!=='PLANNED'||new Date(parent.StartDate).toISOString().slice(0,10)<=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}))
      throw invalid('Select an upcoming semester.',409,'UPCOMING_SEMESTER_REQUIRED');
    if(block.Status!=='PLANNED')throw invalid('Select a planned Block 3.',409,'BLOCK_NOT_OPEN_FOR_PLANNING');
    if(!block.StartDate||!block.EndDate||new Date(block.EndDate)<new Date(block.StartDate))throw invalid('Block dates need review.',409,'BLOCK_DATES_INVALID');
    if(!preview&&(new Date(block.StartDate)<new Date(parent.StartDate)||new Date(block.EndDate)>new Date(parent.EndDate)))
      throw invalid('Block 3 must be within its parent semester.',409,'BLOCK_OUTSIDE_PARENT_SEMESTER');
    if(new Date(block.EndDate).getTime()+86400000<=Date.now())throw invalid('Select a Block 3 that has not ended.',409,'BLOCK_ALREADY_ENDED');
    if(courseId&&!(await retakeRepo.courseExists(c,courseId)))throw invalid('Course not found.',404);
    const majorId=params.majorId===undefined?null:positiveId(params.majorId,'majorId');
    if(cacheable){
      const snapshot=await retakeRepo.currentSnapshot(c,periodId,majorId);
      if(snapshot){
        const items=snapshot.items.map((row:Row)=>({...row,...planRetakeClasses(Number(row.demandStudentCount))}));
        return makeProposalResponse({params,paging,preview,periodId,block,calendarPreview,items,
          excludedStudentCount:snapshot.ExcludedStudentCount,unresolvedAlternativeStudentCount:snapshot.UnresolvedAlternativeStudentCount,
          page:paging.page,limit:paging.limit,computedAt:new Date(snapshot.ComputedAt).toISOString()});
      }
    }
    const requested=filters({...params,academicPeriodId:periodId},['blockPeriodId','semesterPeriodId','courseId'],false);
    // Each report already reads every student's complete transcript. With a fixed
    // planning period, missing courses and data issues do not depend on the OJT
    // eligibility rules/confirmations, so repeating it for every OJT term adds no demand.
    const semesterId=requested.ojtSemesterId??await retakeRepo.latestSemesterId(c);
    const data=semesterId?[await report(c,{...requested,ojtSemesterId:semesterId},undefined,false)]:[];
    const demand=collectRetakeDemand(data);
    const items=demand.items.filter(r=>r.proposedClassCount>0&&(!courseId||r.courseId===courseId));
    const unresolvedAlternativeStudentCount=new Set(data.flatMap(d=>d.rows.filter((r:Row)=>r.alternativeRequirements.length).map((r:Row)=>r.studentId))).size;
    const computedAt=new Date();
    if(cacheable){
      const sourceFingerprint=fingerprint({periodId,majorId,sourceRows:data.map(report=>report.rows.map((row:Row)=>[row.studentId,row.sourceHash]))});
      const snapshot=await retakeRepo.createSnapshot(c,periodId,majorId,sourceFingerprint,demand.excludedStudentCount,unresolvedAlternativeStudentCount,computedAt);
      if(items.length)await retakeRepo.createSnapshotCourses(c,snapshot.SnapshotID,items);
    }
    const response=makeProposalResponse({params,paging,preview,periodId,block,calendarPreview,items,
      excludedStudentCount:demand.excludedStudentCount,unresolvedAlternativeStudentCount,page:paging.page,limit:paging.limit,computedAt:computedAt.toISOString(),scope:requested});
    return response;
  });
}

function makeProposalResponse(input:{params:Row;paging:Row;preview:boolean;periodId:number;block:Row;calendarPreview:Row|null;items:Row[];excludedStudentCount:number;unresolvedAlternativeStudentCount:number;page:number;limit:number;computedAt:string;scope?:Row}){
  const {params,paging,preview,periodId,block,calendarPreview,items,excludedStudentCount,unresolvedAlternativeStudentCount,page,limit,computedAt}=input;
  const courseId=params.courseId===undefined?null:Number(params.courseId);
  const filtered=courseId?items.filter(item=>item.courseId===courseId):items;
  return {scope:input.scope??{academicPeriodId:periodId,...(params.majorId===undefined?{}:{majorId:Number(params.majorId)})},calendarPreview,
    block:{id:preview?null:periodId,source:preview?'CALCULATED':'CONFIGURED',periodCode:block.PeriodCode,name:block.Name,parentPeriodId:block.ParentPeriodID,
      startDate:block.StartDate,endDate:block.EndDate,status:preview?'PREVIEW':block.Status},policy:RETAKE_CLASS_POLICY,
    summary:{courseCount:filtered.length,demandStudentCount:filtered.reduce((n,item)=>n+item.demandStudentCount,0),proposedClassCount:filtered.reduce((n,item)=>n+item.proposedClassCount,0),
      waitingStudentCourseCount:filtered.reduce((n,item)=>n+item.waitingStudentCount,0)},
    excludedStudentCount,unresolvedAlternativeStudentCount,
    limitations:['Số lớp đề xuất: 1 lớp khi nhu cầu từ 1–35 sinh viên; 2 lớp khi trên 35 sinh viên. Đây là số liệu tham khảo, không tự tạo lớp hoặc xác nhận đăng ký.',
      'Mỗi sinh viên chỉ được đếm một lần cho cùng môn trong Block đã chọn. Không tính môn đã đạt hoặc môn học lại đang học.',
      'Chỉ tính môn chưa đạt đã đến hạn trong lộ trình; trường hợp chưa xác định môn lựa chọn cần được đối soát riêng.',
      'Phòng đào tạo cần đối chiếu lớp đã tổ chức, điều kiện tiên quyết, lịch học và nhu cầu đăng ký thực tế trước khi quyết định.',
      'Kết quả được lưu làm bản chụp và tự đánh dấu cần tính lại khi dữ liệu học vụ nguồn thay đổi.'],
    total:filtered.length,page,limit,items:filtered.slice(paging.offset,paging.offset+paging.limit),computedAt};
}
