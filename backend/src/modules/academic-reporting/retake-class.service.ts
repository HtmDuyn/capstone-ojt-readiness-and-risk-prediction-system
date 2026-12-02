import { pool } from '../../config/database';
import { fingerprint } from '../eligibility/eligibility.service';
import { invalid,pagination,positiveId } from '../students/student.validation';
import { filters,report } from './report.repository';
import { collectRetakeDemand,planRetakeClasses,RETAKE_CLASS_POLICY } from './retake-class-proposals';
import type { Row } from './report.repository';
import { previewBlockCalendar } from './block-calendar';

export async function retakeClassProposals(params:Row){
  const paging=pagination(params,['blockPeriodId','semesterPeriodId','ojtSemesterId','cohortId','programId','majorId','courseId']);
  if((params.blockPeriodId===undefined)===(params.semesterPeriodId===undefined))throw invalid('Provide exactly one of blockPeriodId or semesterPeriodId.',400,'PERIOD_SELECTION_REQUIRED');
  const preview=params.semesterPeriodId!==undefined;
  const periodId=positiveId(preview?params.semesterPeriodId:params.blockPeriodId,preview?'semesterPeriodId':'blockPeriodId');
  const courseId=params.courseId===undefined?null:positiveId(params.courseId,'courseId');
  const cacheable=['ojtSemesterId','programId','cohortId','comboId','groupCode','courseId'].every(key=>params[key]===undefined);
  if(!pool)throw invalid('Database is not configured.',503,'DATABASE_UNAVAILABLE');
  const client=await pool.connect();
  try{
    await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
    // Serialize cache refreshes with academic writes; database invalidation triggers use the same lock.
    await client.query("SELECT pg_advisory_xact_lock(hashtext('retake-class-proposal-snapshots'))");
    const c=client;
    let block=(await c.query(`SELECT period.*,
      to_char(period."StartDate",'YYYY-MM-DD') AS "CalendarStart",to_char(period."EndDate",'YYYY-MM-DD') AS "CalendarEnd",
      to_char(year."StartDate",'YYYY-MM-DD') AS "YearStart",to_char(year."EndDate",'YYYY-MM-DD') AS "YearEnd",
      (SELECT to_char(next."StartDate",'YYYY-MM-DD') FROM "AcademicPeriods" next
        WHERE next."Kind"='SEMESTER' AND next."StartDate">period."StartDate" ORDER BY next."StartDate" LIMIT 1) AS "NextSemesterStart",
      to_jsonb(parent) AS "ParentSemester"
      FROM "AcademicPeriods" period
      LEFT JOIN "AcademicYears" year ON year."AcademicYearID"=period."AcademicYearID"
      LEFT JOIN "AcademicPeriods" parent ON parent."AcademicPeriodID"=CASE WHEN $2::boolean THEN period."AcademicPeriodID" ELSE period."ParentPeriodID" END
      WHERE period."AcademicPeriodID"=$1`,[periodId,preview])).rows[0];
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
    if(courseId&&!(await c.query('SELECT 1 FROM "Courses" WHERE "CourseID"=$1',[courseId])).rowCount)throw invalid('Course not found.',404);
    const majorId=params.majorId===undefined?null:positiveId(params.majorId,'majorId');
    if(cacheable){
      const snapshot=(await c.query(`SELECT snapshot.*,
        COALESCE((SELECT jsonb_agg(jsonb_build_object('courseId',row."CourseID",'courseCode',course."CourseCode",'courseName',course."CourseName",
          'demandStudentCount',row."DemandStudentCount",'proposedClassCount',row."ProposedClassCount")
          ORDER BY row."ProposedClassCount" DESC,row."DemandStudentCount" DESC,course."CourseCode")
          FROM "RetakeClassProposalSnapshotCourses" row JOIN "Courses" course ON course."CourseID"=row."CourseID"
          WHERE row."SnapshotID"=snapshot."SnapshotID"),'[]'::jsonb) AS items
        FROM "RetakeClassProposalSnapshots" snapshot
        WHERE snapshot."AcademicPeriodID"=$1 AND snapshot."SpecializationID" IS NOT DISTINCT FROM $2 AND snapshot."Status"='CURRENT'
        ORDER BY snapshot."ComputedAt" DESC,snapshot."SnapshotID" DESC LIMIT 1`,[periodId,majorId])).rows[0];
      if(snapshot){
        const items=snapshot.items.map((row:Row)=>({...row,...planRetakeClasses(Number(row.demandStudentCount))}));
        await c.query('COMMIT');
        return makeProposalResponse({params,paging,preview,periodId,block,calendarPreview,items,
          excludedStudentCount:snapshot.ExcludedStudentCount,unresolvedAlternativeStudentCount:snapshot.UnresolvedAlternativeStudentCount,
          page:paging.page,limit:paging.limit,computedAt:new Date(snapshot.ComputedAt).toISOString()});
      }
    }
    const requested=filters({...params,academicPeriodId:periodId},['blockPeriodId','semesterPeriodId','courseId'],false);
    // Each report already reads every student's complete transcript. With a fixed
    // planning period, missing courses and data issues do not depend on the OJT
    // eligibility rules/confirmations, so repeating it for every OJT term adds no demand.
    const semesterId=requested.ojtSemesterId??(await c.query('SELECT "OJTSemesterID" FROM "OJTSemesters" ORDER BY "OJTSemesterID" DESC LIMIT 1')).rows[0]?.OJTSemesterID;
    const data=semesterId?[await report(c,{...requested,ojtSemesterId:semesterId},undefined,false)]:[];
    const demand=collectRetakeDemand(data);
    const items=demand.items.filter(r=>r.proposedClassCount>0&&(!courseId||r.courseId===courseId));
    const unresolvedAlternativeStudentCount=new Set(data.flatMap(d=>d.rows.filter((r:Row)=>r.alternativeRequirements.length).map((r:Row)=>r.studentId))).size;
    const computedAt=new Date();
    if(cacheable){
      const sourceFingerprint=fingerprint({periodId,majorId,sourceRows:data.map(report=>report.rows.map((row:Row)=>[row.studentId,row.sourceHash]))});
      const snapshot=(await c.query(`INSERT INTO "RetakeClassProposalSnapshots"
        ("AcademicPeriodID","SpecializationID","SourceFingerprint","ExcludedStudentCount","UnresolvedAlternativeStudentCount","ComputedAt")
        VALUES ($1,$2,$3,$4,$5,$6) RETURNING "SnapshotID"`,[periodId,majorId,sourceFingerprint,demand.excludedStudentCount,unresolvedAlternativeStudentCount,computedAt])).rows[0];
      if(items.length)await c.query(`INSERT INTO "RetakeClassProposalSnapshotCourses"
        ("SnapshotID","CourseID","DemandStudentCount","ProposedClassCount")
        SELECT $1,course_id,demand_count,class_count FROM unnest($2::int[],$3::int[],$4::int[]) AS courses(course_id,demand_count,class_count)`,
        [snapshot.SnapshotID,items.map(item=>item.courseId),items.map(item=>item.demandStudentCount),items.map(item=>item.proposedClassCount)]);
    }
    const response=makeProposalResponse({params,paging,preview,periodId,block,calendarPreview,items,
      excludedStudentCount:demand.excludedStudentCount,unresolvedAlternativeStudentCount,page:paging.page,limit:paging.limit,computedAt:computedAt.toISOString(),scope:requested});
    await c.query('COMMIT');
    return response;
  }catch(error){
    await client.query('ROLLBACK');
    throw error;
  }finally{client.release();}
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
