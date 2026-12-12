import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Layers3, RefreshCw, UsersRound } from 'lucide-react';
import { academicReportingService as reports } from '@/services/educationService';
import type { ReportPeriod, RetakeClassReport } from '@/types/education/reporting.types';
import { useEducationCacheRefresh } from '@/hooks/education/useEducationCacheRefresh';
import { EducationStatCard } from './EducationStatCard';
import { educationFilterClass, educationInputClass, educationPanelClass, educationSecondaryButtonClass, educationSectionHeaderClass, educationTableHeadClass, educationTableRowClass } from '@/utils/education/educationWorkspaceUi';
import { educationTableCellClass, educationTableClass, educationTableCodeClass, educationTableHeaderCellClass, educationTableScrollClass } from '@/utils/education/educationTableUi';
import { EducationPagination } from './EducationPagination';
import { EducationNotice, EmptyState, ErrorNotice, LoadingState } from './EducationUi';
import { getRetakePlanningOptions } from '@/utils/education/retakePlanning';
import { usePlanningDate } from '@/hooks/education/usePlanningDate';

type Props = { periods: ReportPeriod[]; catalogLoading: boolean };

const dateLabel = (value: string) => new Date(value).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

export function RetakeClassProposals({ periods, catalogLoading }: Props) {
  const [selectedSemesterId, setSelectedSemesterId] = useState('');
  const [paging, setPaging] = useState({ semesterId: '', page: 1 });
  const [requestState, setRequestState] = useState<{ key: string; data: RetakeClassReport | null; loading: boolean; error: string }>({ key: '', data: null, loading: false, error: '' });
  const [retry, setRetry] = useState(0);
  useEducationCacheRefresh(['/retake-class-proposals:'],()=>setRetry(value=>value+1),300);

  const today = usePlanningDate();
  const { options, defaultOption } = useMemo(() => getRetakePlanningOptions(periods, today), [periods, today]);
  const selected = options.find(option => String(option.semester.id) === selectedSemesterId) ?? defaultOption;
  const semester = selected?.semester;
  const semesterId = semester ? String(semester.id) : '';
  const requestPeriodId = selected?.requestPeriodId;
  const source = selected?.source;
  const page = paging.semesterId === semesterId ? paging.page : 1;
  const setPage = (nextPage: number) => setPaging({ semesterId, page: nextPage });
  const requestKey = requestPeriodId && source ? `${source}:${requestPeriodId}:${page}` : '';
  // Hide a previous period/page synchronously, before the next effect starts its request.
  const data = requestState.key === requestKey ? requestState.data : null;
  const error = requestState.key === requestKey ? requestState.error : '';
  const loading = Boolean(requestKey) && (requestState.key !== requestKey || requestState.loading);

  useEffect(() => {
    const controller = new AbortController();
    if (!requestPeriodId || !source) {
      setRequestState({ key: '', data: null, loading: false, error: '' });
      return () => controller.abort();
    }

    setRequestState({ key: requestKey, data: null, loading: true, error: '' });
    reports.retakeClassProposals(
      requestPeriodId,
      {},
      page,
      controller.signal,
      source,
    )
      .then(result => { if (!controller.signal.aborted) setRequestState({ key: requestKey, data: result, loading: false, error: '' }); })
      .catch(reason => {
        if (!controller.signal.aborted) setRequestState({ key: requestKey, data: null, loading: false, error: reason instanceof Error ? reason.message : 'Không tải được đề xuất mở lớp.' });
      });
    return () => controller.abort();
  }, [requestPeriodId, source, page, requestKey, retry]);

  const metricCards = data ? [
    { label: 'Môn cần hỗ trợ', value: data.summary.courseCount, detail: 'Môn có sinh viên cần học', icon: BookOpen, tone: 'orange' },
    { label: 'Lượt sinh viên có nhu cầu', value: data.summary.demandStudentCount, detail: 'Một sinh viên có thể cần nhiều môn', icon: UsersRound, tone: 'blue' },
    { label: 'Lớp đề xuất', value: data.summary.proposedClassCount, detail: 'Tham khảo theo sĩ số từng môn', icon: Layers3, tone: 'emerald' },
  ] as const : [];

  return (
    <section id="retake-class-proposals" aria-label="Đề xuất lớp hỗ trợ" className="space-y-5">
      {catalogLoading && <LoadingState title="Đang tải học kỳ…" framed />}
      {!catalogLoading && <div className={educationFilterClass}>
        <label htmlFor="retake-planning-semester" className="grid min-w-0 gap-2 text-xs font-semibold text-slate-600">
          <span>Kỳ lập nhu cầu lớp hỗ trợ</span>
          <select id="retake-planning-semester" value={semesterId} disabled={!options.length} onChange={event => { setSelectedSemesterId(event.target.value); setPaging({ semesterId: event.target.value, page: 1 }); }} className={`${educationInputClass} sm:max-w-md`}>
            {!semesterId && <option value="">{options.length ? 'Chọn học kỳ' : 'Chưa có học kỳ phù hợp'}</option>}
            {options.map(option => <option key={option.semester.id} value={option.semester.id}>{option.semester.name || option.semester.periodCode} · {option.semester.startDate.slice(0, 10) <= today ? 'Kỳ hiện tại' : 'Kỳ sắp tới'}</option>)}
          </select>
        </label>
        <p className="mt-3 text-xs leading-5 text-slate-500">Mặc định chọn kỳ hiện tại đến hết ngày bắt đầu Block 3; từ ngày tiếp theo chọn kỳ kế tiếp. Có thể chọn lại kỳ hiện tại khi Block 3 chưa kết thúc.</p>
      </div>}
      {!catalogLoading && !selected && <EmptyState title={options.length ? 'Chưa có học kỳ kế tiếp' : 'Chưa có học kỳ phù hợp'} description={options.length ? 'Bạn có thể chọn kỳ hiện tại trong bộ lọc để tra cứu nhu cầu lớp hỗ trợ.' : 'Cần có học kỳ hiện tại hoặc sắp tới với lịch Block 3 hợp lệ.'} framed />}
      {!catalogLoading && loading && <LoadingState title="Đang tải đề xuất lớp hỗ trợ…" framed />}
      {error && <ErrorNotice message={error} action={<button type="button" onClick={() => setRetry(value => value + 1)} className={educationSecondaryButtonClass}><RefreshCw size={15} aria-hidden="true" />Thử lại</button>} />}

      {data && !loading && <>
        <div className={`${educationFilterClass} flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between`}>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-orange-700">Kỳ dự kiến</p>
            <h3 className="mt-1 text-lg font-bold tracking-tight text-slate-900">{semester?.periodCode ?? data.block.periodCode}</h3>
          </div>
          <div className="flex min-w-0 flex-wrap gap-x-5 gap-y-2 text-xs leading-6 text-slate-600">
            {data.calendarPreview && <span><span className="font-semibold text-slate-700">Block 10</span> · {dateLabel(data.calendarPreview.mainSemester.startDate)} – {dateLabel(data.calendarPreview.mainSemester.endDate)}</span>}
            <span><span className="font-semibold text-slate-700">Block 3</span> · {dateLabel(data.block.startDate)} – {dateLabel(data.block.endDate)}</span>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {metricCards.map(({ label, value, detail, icon: Icon, tone }) => <EducationStatCard key={label} label={label} value={value.toLocaleString('vi-VN')} description={detail} icon={<Icon size={21} aria-hidden="true" />} tone={tone} />)}
        </div>

        <EducationNotice tone="info">
          <p>Mỗi môn có nhu cầu từ <strong>1–35 sinh viên</strong> được đề xuất 1 lớp; trên 35 sinh viên được đề xuất 2 lớp. Số liệu chỉ để tham khảo, chưa phải quyết định mở lớp.</p>
        </EducationNotice>

        {data.excludedStudentCount > 0 && <EducationNotice tone="warning">{data.excludedStudentCount} sinh viên thiếu dữ liệu học vụ. Số liệu có thể chưa đầy đủ.</EducationNotice>}

        <div className={educationPanelClass}>
          <div className={`${educationSectionHeaderClass} flex flex-wrap items-start justify-between gap-4`}>
            <div className="flex min-w-0 items-start gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600"><BookOpen size={21} aria-hidden="true" /></span><div className="min-w-0"><h3 className="text-lg font-bold tracking-tight text-slate-900">Danh sách môn cần hỗ trợ</h3><p className="mt-1 text-xs leading-5 text-slate-500">{data.total.toLocaleString('vi-VN')} môn trong phạm vi đã chọn</p></div></div>
            <p className="text-xs leading-5 text-slate-500">Tính lúc {new Date(data.computedAt).toLocaleString('vi-VN')}</p>
          </div>
          {data.items.length === 0 ? <EmptyState title="Chưa có môn cần hỗ trợ" description="Không tìm thấy sinh viên rớt môn cần học lại hoặc còn môn kỳ 5 chưa học." icon={<BookOpen size={22} />} /> : <div role="region" aria-label="Danh sách môn cần hỗ trợ" tabIndex={0} className={educationTableScrollClass}>
            <table className={`${educationTableClass} min-w-[760px]`}>
              <thead className={educationTableHeadClass}><tr>
                <th scope="col" className={`${educationTableHeaderCellClass} w-16 text-center`}>STT</th><th scope="col" className={`${educationTableHeaderCellClass} w-32`}>Mã môn</th><th scope="col" className={`${educationTableHeaderCellClass} min-w-52`}>Tên môn</th><th scope="col" className={`${educationTableHeaderCellClass} w-48 text-center`}>Số lượng sinh viên có nhu cầu</th><th scope="col" className={`${educationTableHeaderCellClass} w-40 text-center`}>Số lượng lớp đề xuất</th>
              </tr></thead>
              <tbody>{data.items.map((item, index) => <tr key={item.courseId} className={educationTableRowClass}>
                <td className={`${educationTableCellClass} text-center tabular-nums text-slate-400`}>{(page - 1) * data.limit + index + 1}</td><td className={educationTableCellClass}><span className={educationTableCodeClass}>{item.courseCode}</span></td><td className={`${educationTableCellClass} font-medium text-slate-800`}>{item.courseName}</td><td className={`${educationTableCellClass} text-center font-semibold tabular-nums text-slate-700`}>{item.demandStudentCount.toLocaleString('vi-VN')}</td><td className={`${educationTableCellClass} text-center`}><span className="inline-flex min-w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold tabular-nums text-slate-700">{item.proposedClassCount}</span></td>
              </tr>)}</tbody>
            </table>
          </div>}
          {data.total > data.limit && <EducationPagination page={page} totalPages={Math.ceil(data.total / data.limit)} onPageChange={setPage} disabled={loading} total={data.total} pageSize={data.limit} itemLabel="môn học" ariaLabel="Phân trang môn cần hỗ trợ" />}
        </div>
      </>}
    </section>
  );
}
