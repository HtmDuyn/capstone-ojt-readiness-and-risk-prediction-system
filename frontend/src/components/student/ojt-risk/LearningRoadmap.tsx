import { useId, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Info, Route, Sparkles } from 'lucide-react';
import type { RiskAssessment } from '@/services/studentService';
import type { AcademicProgress } from '@/types/student/portal';
import { focusClass } from './risk-ui';

type RoadmapCourse = RiskAssessment['roadmap']['items'][number];

function ojtRoadmapCourses(roadmap: RiskAssessment['roadmap'], academicProgress?: AcademicProgress) {
  return roadmap.items.flatMap(course => {
    const semester = course.recommendedSemester;
    if (!Number.isInteger(semester) || semester < 1 || semester > Math.min(5, roadmap.targetSemester)) return [];

    const requirement = academicProgress?.requirements.find(item => course.requirementId != null
      ? item.id === course.requirementId
      : item.courseId === course.courseId || item.matchedCourseId === course.courseId || item.choices.includes(course.courseId));
    const credits = course.credits ?? requirement?.credits;
    const countsForOjt = course.countsForOjt ?? (requirement?.excludedFromOjtCredits === false);
    return countsForOjt && credits != null && credits > 0 ? [{ course, credits }] : [];
  });
}

function PrerequisiteDetails({ course }: { course: RoadmapCourse }) {
  const missing = course.prerequisites
    .map((group, index) => ({ group, number: index + 1 }))
    .filter(({ group }) => !group.satisfied);
  if (!missing.length) return null;

  return <div className="mt-2 space-y-2 break-words text-xs leading-relaxed text-amber-800">
    <ul className="space-y-2">
      {missing.map(({ group, number }) => {
        const code = group.groupCode?.trim();
        const sourceNumber = code?.match(/^SOURCE_CLAUSE_(\d+)$/)?.[1];
        const referenceCourses = group.referenceCourses?.length ? group.referenceCourses : undefined;
        const requiredCount = referenceCourses ? 1 : group.remainingRequired;
        const listedCourses = (referenceCourses ?? group.courses.filter(member => !member.passed)).map(member => {
          const id = 'courseId' in member ? member.courseId : undefined;
          const label = [member.courseCode, member.name].filter(Boolean).join(' – ');
          return { key: id ?? member.courseCode, label: label || 'Môn chưa xác định' };
        });
        const onlyCourse = listedCourses.length === 1 && requiredCount === 1 ? listedCourses[0] : undefined;
        return <li key={code || number}>
          {course.prerequisites.length > 1 && <p className="font-semibold">Nhóm {sourceNumber ?? number}</p>}
          {onlyCourse ? (
            <p><strong className="font-semibold">Cần đạt trước:</strong> {onlyCourse.label}.</p>
          ) : <>
            <p>
              <strong className="font-semibold">Cần đạt thêm {requiredCount} môn</strong>
              {listedCourses.length > requiredCount && <> trong {listedCourses.length} môn sau</>}.
            </p>
            {!!listedCourses.length && <ul className="mt-0.5 list-disc pl-5">
              {listedCourses.map(member => <li key={member.key}>{member.label}</li>)}
            </ul>}
          </>}
          {referenceCourses && <p className="mt-0.5">Theo chương trình đào tạo. Hệ thống chưa xác nhận bạn đã đạt {onlyCourse ? 'môn này' : 'các môn này'}.</p>}
          {!referenceCourses && !!group.passedCount && group.minimumPassed != null && <p className="mt-0.5">
            Bạn đã đạt {group.passedCount}/{group.minimumPassed} môn cần thiết.
          </p>}
          {!referenceCourses && listedCourses.length < group.remainingRequired && <p className="mt-0.5">
            {listedCourses.length ? 'Danh sách này còn thiếu môn.' : 'Hệ thống chưa có danh sách môn cần đạt.'}
          </p>}
        </li>;
      })}
    </ul>
    {course.prerequisiteText && <p>
      <span className="font-semibold">Điều kiện ghi trong khung đào tạo:</span> {course.prerequisiteText}
    </p>}
  </div>;
}

export function LearningRoadmap({ roadmap, embedded = false, timeline = false, academicProgress }: {
  roadmap: RiskAssessment['roadmap'];
  embedded?: boolean;
  timeline?: boolean;
  academicProgress?: AcademicProgress;
}) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  const closed = roadmap.status === 'OUT_OF_SCOPE';
  const deadline = Date.parse(roadmap.assessmentDeadline ?? '');
  const ordered = roadmap.status === 'READY'
    ? ojtRoadmapCourses(roadmap, academicProgress).sort((a, b) => a.course.priority - b.course.priority)
    : [];
  const visible = expanded ? ordered : ordered.slice(0, 4);

  return <section aria-label="Lộ trình học tập đề xuất" className="min-w-0">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-2.5">
        {timeline ? <Route size={18} className="mt-0.5 shrink-0 text-blue-600" aria-hidden="true" /> : <Sparkles size={18} className="mt-0.5 shrink-0 text-indigo-500" aria-hidden="true" />}
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-slate-900">Lộ trình học tập đề xuất</h3>
          <p className="mt-1 text-sm leading-relaxed text-slate-500">{roadmap.status === 'READY' ? roadmap.objective : roadmap.message}</p>
        </div>
      </div>
      {!closed && <span className={timeline ? 'rounded-md border border-blue-100 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700' : 'text-xs font-medium leading-6 text-slate-500'}>Tư vấn đến hết kỳ 5</span>}
    </div>

    {!closed && roadmap.status !== 'COMPLETED' && Number.isFinite(deadline) && <p className="mt-3 text-sm text-slate-600">
      Hạn xét OJT <time className="font-semibold text-slate-800" dateTime={roadmap.assessmentDeadline ?? undefined}>
        {new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(deadline)}
      </time>
    </p>}

    {!closed && !!roadmap.actions.length && <div className="mt-4 text-sm text-slate-700">
      <h4 className="font-semibold text-slate-900">Việc bạn nên làm tiếp theo</h4>
      <ul className="mt-1 list-disc space-y-1 pl-5 leading-relaxed">
        {roadmap.actions.map((action, index) => <li key={index}>{action}</li>)}
      </ul>
    </div>}

    {closed || roadmap.status === 'COMPLETED' ? null : roadmap.status !== 'READY' ? <div className="mt-4 flex items-start gap-2.5 text-sm leading-relaxed text-slate-500">
      <Info size={17} className="mt-0.5 shrink-0 text-slate-400" aria-hidden="true" />
      <div><p className="font-medium text-slate-700">{roadmap.status === 'NOT_AVAILABLE' ? 'Lộ trình chưa sẵn sàng' : 'Cần đối soát chương trình đào tạo'}</p>
        {roadmap.status === 'DATA_INCOMPLETE' && <p className="mt-1">Kiểm tra thông tin kỳ học, số tín chỉ và điều kiện tiên quyết với Phòng Đào tạo.</p>}</div>
    </div> : ordered.length === 0 ? <div className="mt-4 flex items-start gap-2.5 text-sm leading-relaxed text-slate-500">
      <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" />
      <p>Hiện chưa có môn để đề xuất thêm trong phạm vi kỳ 1–5. Hãy theo dõi bảng điểm và kết quả xét OJT.</p>
    </div> : <div className={timeline ? 'mt-4' : 'mt-4 sm:pl-7'}>
      <ol id={listId} className={timeline ? 'mt-4 space-y-3' : 'mt-3 list-decimal space-y-3.5 pl-5 marker:font-semibold marker:text-slate-400'}>
        {visible.map(({ course, credits }, index) => (
          <li key={course.courseId} value={index + 1} className={timeline ? 'relative min-w-0 pl-10 sm:pl-12' : 'min-w-0 pl-1'}>
            {timeline && <><span aria-hidden="true" className="absolute left-0 top-4 grid size-7 place-items-center rounded-full border border-blue-200 bg-blue-50 text-xs font-semibold tabular-nums text-blue-700">{index + 1}</span>{index < visible.length - 1 && <span aria-hidden="true" className="absolute bottom-[-28px] left-[13px] top-11 w-px bg-slate-200" />}</>}
            <div className={timeline ? 'rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-3' : 'rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2'}>
            <div className={timeline ? 'flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4' : ''}>
            <div className="min-w-0 flex-1">
            <p className="break-words text-sm leading-7 text-slate-600">
              <strong className="font-semibold text-slate-900">{course.action === 'RETAKE' ? 'Học lại' : 'Học mới'} {course.courseCode ?? course.name ?? 'môn trong chương trình'}</strong>
              {course.courseCode && course.name && <> — {course.name}</>}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">Kỳ {course.recommendedSemester} trong chương trình đào tạo</p>
            <p className="my-1 inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-white px-2 py-1 text-xs font-semibold text-emerald-700"><CheckCircle2 size={14} aria-hidden="true" />Đạt môn này sẽ được tính {credits} tín chỉ xét OJT</p>
            <PrerequisiteDetails course={course} />
            {course.feasibility&&<p className="mt-1 text-xs text-slate-600">{course.feasibility==='CONDITIONAL' && course.earliestSemester != null && course.earliestSemester >= 1 && course.earliestSemester <= 5
              ? `Theo lịch dự kiến, kỳ ${course.earliestSemester} là thời điểm sớm nhất có thể học môn này. Hãy kiểm tra lớp mở và ngày có điểm trước khi đăng ký.`
              : course.feasibility==='NOT_SCHEDULED_BEFORE_DEADLINE'
                ? 'Lộ trình hiện tại chưa xếp được môn này kịp đợt xét OJT.'
                : 'Chưa đủ thông tin về lịch học để xác định môn này có thể hoàn thành trước hạn xét OJT.'}</p>}
            {(course.canPlan || !!course.dependentCourses?.length) && <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-6">
              {course.canPlan && <span className="inline-flex items-center gap-1.5 text-emerald-700">
                <CheckCircle2 size={12} aria-hidden="true" /> Đã đáp ứng điều kiện tiên quyết theo dữ liệu hiện tại
              </span>}
              {!!course.dependentCourses?.length && <span className="text-slate-500">Đạt môn này có thể giúp bạn đủ điều kiện học {course.dependentCourses.map(c => c.courseCode ?? c.name ?? 'môn trong chương trình').join(', ')}.</span>}
            </div>}
            {course.isAlternative && <p className="mt-1 text-xs leading-6 text-slate-500">Bạn có thể chọn môn này hoặc một môn khác trong cùng nhóm lựa chọn.</p>}
            </div>
            </div></div>
          </li>
        ))}
      </ol>
      {ordered.length > 4 && <button type="button" aria-expanded={expanded} aria-controls={listId} onClick={() => setExpanded(value => !value)} className={`mt-4 inline-flex items-center gap-1.5 rounded py-1 text-sm font-medium ${timeline ? 'text-blue-600 hover:text-blue-800' : 'text-indigo-600 hover:text-indigo-800'} ${focusClass}`}>
        {expanded ? 'Thu gọn lộ trình' : `Xem thêm ${ordered.length - 4} môn`}
        <ChevronDown size={15} className={expanded ? 'rotate-180' : ''} aria-hidden="true" />
      </button>}
      <p className="mt-4 text-xs leading-relaxed text-slate-500">Lộ trình chỉ gồm các môn kỳ 1–5 có tín chỉ xét OJT. Hãy kiểm tra môn cần đạt trước và lịch mở lớp trước khi đăng ký.</p>
    </div>}
    {!embedded && <RoadmapNotes roadmap={roadmap} academicProgress={academicProgress} />}
  </section>;
}

export function RoadmapNotes({roadmap,academicProgress,accordion=false}:{roadmap:RiskAssessment['roadmap'];academicProgress?:AcademicProgress;accordion?:boolean}){
  if (roadmap.status === 'OUT_OF_SCOPE') return null;
  const explainedCourses = ojtRoadmapCourses(roadmap, academicProgress).map(({ course }) => course).filter(course => course.explanation);
  return <details className={accordion ? 'group mt-5 rounded-xl border border-slate-200 bg-white px-4 py-2' : 'group mt-4 border-t border-slate-200/80 pt-3'} onToggle={event => event.currentTarget.querySelector('summary')?.setAttribute('aria-expanded', String(event.currentTarget.open))}>
    <summary aria-expanded={false} className={`flex cursor-pointer list-none items-center justify-between gap-3 rounded py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 [&::-webkit-details-marker]:hidden ${focusClass}`}>
      <span>Giải thích &amp; lưu ý về lộ trình</span>
      <span className="flex shrink-0 items-center gap-2 text-xs font-medium">
        <span className="group-open:hidden">Xem chi tiết</span><span className="hidden group-open:inline">Thu gọn</span>
        <ChevronDown size={16} className="group-open:hidden" aria-hidden="true"/><ChevronUp size={16} className="hidden group-open:block" aria-hidden="true"/>
      </span>
    </summary>
    <div className="pt-3 text-sm leading-relaxed text-slate-600">
      <p>{roadmap.message}</p>
      {roadmap.status === 'READY' && !!explainedCourses.length && <ul className="mt-3 list-disc space-y-2 pl-4">{explainedCourses.map(course => <li key={course.courseId}><strong className="font-medium text-slate-800">{course.courseCode ?? course.name ?? 'Môn học'}</strong>: {course.explanation}</li>)}</ul>}
      <ul className="mt-3 list-disc space-y-2 pl-4">{roadmap.limitations.map((limitation, index) => <li key={index}>{limitation}</li>)}</ul>
    </div>
  </details>;
}
