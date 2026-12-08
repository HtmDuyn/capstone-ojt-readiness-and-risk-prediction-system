import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { EnterpriseScreenHeader } from '@/components/enterprise/EnterpriseScreenHeader';
import { CandidateDetailModal } from '@/components/enterprise/CandidateDetailModal';
import { Users, Search, CheckCircle2, XCircle, Eye, Check, X, Loader2, AlertCircle, ChevronLeft, ChevronRight } from 'lucide-react';
import { notifyEnterprise } from '@/utils/enterprise/enterpriseToast';
import { enterpriseService, type EnterpriseCandidateItem, type EnterpriseCandidatePeriod, type EnterpriseAcceptancePreview, type EnterpriseCandidateSummary } from '@/services/enterpriseService';
import { describeApiError } from '@/services/apiService';
import { useEnterprise } from '@/contexts/EnterpriseContext';
import { WorkflowModal, workflowInput, workflowPrimary, workflowSecondary } from '@/components/qhdn/StudentWorkflowUi';
import { enterprisePeriodLabels, formatRecruitmentDateTime } from '@/utils/enterprise/recruitment';
import { friendlyErrorMessage } from '@/utils/shared/friendlyError';
import { subscribeVisibleRefresh } from '@/utils/shared/visibleRefresh';
import { candidateFilterMetadata } from '@/utils/enterprise/candidateFilterMetadata';

const candidateFilterInput = 'h-11 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-100 disabled:bg-slate-50 disabled:text-slate-400';
const candidateFilterLabel = 'mb-1.5 block text-xs font-semibold text-slate-600';
const candidateIconAction = 'inline-flex size-10 items-center justify-center bg-transparent transition-opacity hover:opacity-75 active:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ojt-focus)] disabled:cursor-not-allowed disabled:opacity-40';
const emptySummary: EnterpriseCandidateSummary = { totalStudents: 0, accepted: 0, rejected: 0, remainingSlots: 0 };
const candidateCards = [
  { key: 'totalStudents', label: 'Tổng số sinh viên', valueColor: 'text-[var(--ojt-accent)]' },
  { key: 'accepted', label: 'Đã nhận', valueColor: 'text-emerald-700' },
  { key: 'rejected', label: 'Đã từ chối', valueColor: 'text-rose-700' },
  { key: 'remainingSlots', label: 'Chỉ tiêu còn lại', valueColor: 'text-[var(--ojt-menu-accent-ink)]' },
] as const;
// Chỉ thao tác với hồ sơ còn chờ phản hồi và thuộc lần điều phối mới nhất.
const eligible = (candidate: EnterpriseCandidateItem) =>
  candidate.decision === 'PENDING' && candidate.isLatestCoordination && candidate.canRespond !== false;

// Trang Duyệt hồ sơ cho phép xem CV, tiếp nhận và từ chối từng hồ sơ hoặc nhiều hồ sơ cùng lúc.
export const EnterpriseCandidates: React.FC = () => {
  const { error: profileError } = useEnterprise();
  const [candidates, setCandidates] = useState<EnterpriseCandidateItem[]>([]);
  const [candidateTotal,setCandidateTotal]=useState(0);
  const [candidateSummary, setCandidateSummary] = useState<{ scope: string; data: EnterpriseCandidateSummary } | null>(null);
  const [candidateRounds,setCandidateRounds]=useState<Array<[string,string]>>([]);
  const [candidatePeriods, setCandidatePeriods] = useState<EnterpriseCandidatePeriod[]>([]);
  const [years, setYears] = useState<Array<{ id: number; code: string }>>([]);
  const [periodsLoading, setPeriodsLoading] = useState(true);
  const [periodsError, setPeriodsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCandidate, setSelectedCandidate] = useState<EnterpriseCandidateItem | null>(null);
  const [selectedYearId, setSelectedYearId] = useState('');
  const defaultYearApplied = useRef(false);
  const [selectedPeriodStatus, setSelectedPeriodStatus] = useState<'' | 'ACTIVE' | 'CLOSED'>('');
  const [selectedRoundId, setSelectedRoundId] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearchTerm,setDebouncedSearchTerm]=useState('');
  const [page, setPage] = useState(1);
  const [rejection, setRejection] = useState<{ candidateIds: number[]; studentName?: string } | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectionError, setRejectionError] = useState('');
  const [rejectionBusy, setRejectionBusy] = useState(false);
  const limit = 10;
  const [selectedIds,setSelectedIds]=useState<Set<number>>(new Set());
  const [acceptance,setAcceptance]=useState<EnterpriseAcceptancePreview|null>(null);
  const [acceptanceMode,setAcceptanceMode]=useState<'single'|'bulk'>('bulk');
  const [bulkLoading,setBulkLoading]=useState(false),[allowOverCapacity,setAllowOverCapacity]=useState(false);
  const [singleLoadingId,setSingleLoadingId]=useState<number|null>(null);
  const [refreshCount, setRefreshCount] = useState(0);
  const [acceptanceBusy,setAcceptanceBusy]=useState(false);
  const [acceptanceError,setAcceptanceError]=useState('');
  const decisionBusy = bulkLoading || singleLoadingId !== null || acceptanceBusy || rejectionBusy;
  const pauseAutoRefresh = useRef(false);
  pauseAutoRefresh.current = periodsLoading || loading || decisionBusy || acceptance !== null || rejection !== null;
  // Danh sách ứng viên đọc trực tiếp từ API. Tạm dừng làm mới khi đang xử lý hồ sơ.
  useEffect(() => subscribeVisibleRefresh(() => setRefreshCount(value => value + 1), {
    interval: 60_000, canRefresh: () => !pauseAutoRefresh.current,
  }), []);
  // Sau khi API xác nhận, cập nhật bảng ngay và bỏ chọn các hồ sơ vừa xử lý.
  const applyCompletedDecision=(ids:number[],decision:'ACCEPTED'|'REJECTED',reason?:string)=>{
    const completedIds=new Set(ids);
    const removeFromList=filterStatus!=='ALL'&&filterStatus!==decision;
    if(removeFromList)setCandidateTotal(total=>Math.max(0,total-candidates.filter(candidate=>completedIds.has(candidate.id)).length));
    setCandidates(previous=>removeFromList
      ?previous.filter(candidate=>!completedIds.has(candidate.id))
      :previous.map(candidate=>completedIds.has(candidate.id)?{
        ...candidate,decision,canRespond:false,
        ...(decision==='REJECTED'?{rejectReason:reason}:{}),
        jobApplication:candidate.jobApplication?{...candidate.jobApplication,status:decision}:candidate.jobApplication,
      }:candidate));
    setSelectedIds(previous=>new Set([...previous].filter(id=>!completedIds.has(id))));
    setSelectedCandidate(previous=>previous&&completedIds.has(previous.id)?null:previous);
  };
  useEffect(() => {
    setSelectedIds(new Set());
  }, [selectedYearId, selectedPeriodStatus, selectedRoundId, filterStatus, debouncedSearchTerm]);

  const searchQuery = searchTerm.trim();
  useEffect(() => {
    if (searchQuery === debouncedSearchTerm) return;
    // Chờ người dùng ngừng gõ rồi đổi từ khóa và về trang đầu trong cùng lượt cập nhật.
    const timer = window.setTimeout(() => {
      setDebouncedSearchTerm(searchQuery);
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchQuery, debouncedSearchTerm]);
  // Xem trước chỉ tiêu còn lại và số sinh viên dự kiến tiếp nhận trước khi xác nhận.
  const previewAcceptance=async(ids:number[],mode:'single'|'bulk'='bulk')=>{
    if(decisionBusy||acceptance||rejection||!ids.length)return;
    if(mode==='bulk')setBulkLoading(true);else setSingleLoadingId(ids[0]);
    setAcceptanceError('');setAllowOverCapacity(false);
    setAcceptanceMode(mode);
    try{setAcceptance(await enterpriseService.previewAcceptance(ids));setSelectedCandidate(null);}
    catch(err){notifyEnterprise(friendlyErrorMessage(err, 'Không kiểm tra được chỉ tiêu lúc này. Vui lòng thử lại.'), 'error');}
    finally{if(mode==='bulk')setBulkLoading(false);else setSingleLoadingId(null);}
  };
  // Xác nhận theo kết quả xem trước. Khi hệ thống báo dữ liệu đã đổi, tải lại để người dùng kiểm tra.
  const confirmAcceptance=async()=>{
    if(!acceptance||(acceptanceMode==='bulk'?bulkLoading:acceptanceBusy)||(acceptance.overCapacity&&!allowOverCapacity))return;
    if(acceptanceMode==='bulk')setBulkLoading(true);else setAcceptanceBusy(true);
    setAcceptanceError('');
    try{
      await enterpriseService.acceptCandidates(acceptance,allowOverCapacity,'Doanh nghiệp đồng ý tiếp nhận sinh viên thực tập.');
      notifyEnterprise(`Đã tiếp nhận ${acceptance.totalSelected} sinh viên. Số thực nhận và chênh lệch chỉ tiêu đã được cập nhật.`);
      applyCompletedDecision(acceptance.candidateIds,'ACCEPTED');
      setAcceptance(null);
      void fetchCandidates(true);
    }catch(err:any){
      setAcceptanceError(friendlyErrorMessage(err, 'Chưa thể xác nhận tiếp nhận sinh viên. Vui lòng thử lại.'));
      if(err?.response?.data?.errorCode==='BULK_ACCEPTANCE_CHANGED'){
        try{setAcceptance(await enterpriseService.previewAcceptance(acceptance.candidateIds));setAllowOverCapacity(false);}
        catch(refreshError:any){setAcceptanceError(friendlyErrorMessage(refreshError, 'Hãy đóng hộp thoại và tải lại danh sách.'));}
      }
    }finally{if(acceptanceMode==='bulk')setBulkLoading(false);else setAcceptanceBusy(false);}
  };

  useEffect(() => {
    if (periodsLoading || periodsError || !selectedYearId) return;
    if (!years.some(year => String(year.id) === selectedYearId)) {
      setSelectedYearId('');
      setSelectedRoundId('');
      setPage(1);
    }
  }, [periodsLoading, periodsError, selectedYearId, years]);

  const semesterIds = useMemo(
    () => candidatePeriods.filter(period =>
      (!selectedYearId || String(period.academicYearId) === selectedYearId)
      && (!selectedPeriodStatus || period.periodStatus === selectedPeriodStatus)
    ).map(period => period.ojtSemesterId).join(','),
    [candidatePeriods, selectedYearId, selectedPeriodStatus]
  );
  const candidatePeriodStatuses = useMemo(
    () => new Map(candidatePeriods.map(period => [period.ojtSemesterId, period.periodStatus])),
    [candidatePeriods]
  );
  const summaryScope = `${semesterIds}:${selectedRoundId}`;
  const summary = candidateSummary?.scope === summaryScope ? candidateSummary.data : null;
  const availableRounds = candidateRounds;

  // Tải danh sách năm học và đợt OJT trước để xác định phạm vi lọc hồ sơ.
  useEffect(() => {
    const controller = new AbortController();
    setPeriodsLoading(true);
    setPeriodsError(null);
    Promise.resolve().then(() => {
      controller.signal.throwIfAborted();
      return enterpriseService.listCandidatePeriods(controller.signal);
    })
      .then((response) => {
        if (!controller.signal.aborted) {
          const metadata = candidateFilterMetadata(response?.data);
          setCandidatePeriods(metadata.periods);
          setYears(metadata.years);
          if (!defaultYearApplied.current) {
            setSelectedYearId(metadata.currentYearId === null ? '' : String(metadata.currentYearId));
            defaultYearApplied.current = true;
          }
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const message = describeApiError(err, 'Không thể tải danh sách năm học và đợt OJT');
        setPeriodsError(message);
        console.error('Failed to load enterprise candidate periods:', err);
      })
      .finally(() => {
        if (!controller.signal.aborted) setPeriodsLoading(false);
      });
    return () => controller.abort();
  }, [refreshCount]);

  const candidatesRequest = useRef<AbortController | null>(null);
  // Mỗi lần đổi bộ lọc hoặc trang, hủy yêu cầu trước để kết quả cũ không ghi đè danh sách mới.
  const fetchCandidates = useCallback(async (background = false) => {
    if (periodsLoading) return;
    candidatesRequest.current?.abort();
    if (!semesterIds) {
      setCandidates([]);
      setCandidateTotal(0);
      setCandidateSummary(periodsError ? null : { scope: summaryScope, data: emptySummary });
      setCandidateRounds([]);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    candidatesRequest.current = controller;
    setLoading(!background);
    setError(null);
    try {
      const res = await enterpriseService.listCandidates({
        page,limit,
        ...(selectedYearId ? { academicYearId: Number(selectedYearId) } : {}),
        ...(filterStatus!=='ALL'?{decision:filterStatus}:{}),
        ...(debouncedSearchTerm ? { search: debouncedSearchTerm } : {}),
        ...(selectedRoundId?{roundId:selectedRoundId}:{}),
        ojtSemesterIds: semesterIds,
      }, controller.signal);
      if (!controller.signal.aborted && res?.success && res.data) {
        const items = res.data.items || [];
        setCandidates(items);
        const noLongerEligible = new Set(items.filter(candidate => !eligible(candidate)).map(candidate => candidate.id));
        if (noLongerEligible.size) {
          setSelectedIds(previous => new Set([...previous].filter(id => !noLongerEligible.has(id))));
        }
        setCandidateTotal(res.data.total||0);
        setCandidateSummary(res.data.summary ? { scope: summaryScope, data: res.data.summary } : null);
        setCandidateRounds((res.data.rounds||[]).map(round=>[round.id,round.name] as [string,string]));
      }
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      const message = describeApiError(err, 'Không thể tải danh sách ứng viên');
      setError(message);
      console.error('Failed to load candidates:', err);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [periodsLoading, periodsError, semesterIds, page, selectedYearId, filterStatus, debouncedSearchTerm, selectedRoundId, summaryScope, refreshCount]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => { if (active) void fetchCandidates(); });
    return () => { active = false; candidatesRequest.current?.abort(); };
  }, [fetchCandidates]);

  const filteredCandidates = candidates;
  const reviewSchedules = useMemo(() => {
    const schedules = new Map<number, NonNullable<EnterpriseCandidateItem['recruitmentRound']>>();
    for (const candidate of filteredCandidates) {
      if (candidatePeriodStatuses.get(candidate.ojtSemesterId) === 'ACTIVE' && candidate.recruitmentRound) {
        schedules.set(candidate.recruitmentRound.id, candidate.recruitmentRound);
      }
    }
    return [...schedules.values()];
  }, [filteredCandidates, candidatePeriodStatuses]);
  const totalPages = Math.max(1, Math.ceil(candidateTotal / limit));
  const visibleCandidates = filteredCandidates;
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);
  const selectable=filteredCandidates.filter(eligible);
  const selected=selectable.filter(candidate=>selectedIds.has(candidate.id));

  const openRejection = (candidateIds: number[], studentName?: string) => {
    if (decisionBusy || acceptance || rejection || !candidateIds.length) return;
    setRejectionReason('');
    setRejectionError('');
    setSelectedCandidate(null);
    setRejection({ candidateIds, studentName });
  };

  const handleDecision = (candidateId: number, decision: 'ACCEPTED' | 'REJECTED') => {
    if (decision === 'ACCEPTED') {
      void previewAcceptance([candidateId], 'single');
    } else {
      const candidate = selectedCandidate ?? candidates.find(item => item.id === candidateId);
      openRejection([candidateId], candidate?.student.fullName);
    }
  };

  // Từ chối cần lý do. Số hồ sơ quyết định dùng API cho một hồ sơ hay xử lý hàng loạt.
  const submitRejection = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const reason = rejectionReason.trim();
    if (!rejection || decisionBusy || !reason) return;
    setRejectionBusy(true);
    setRejectionError('');
    const { candidateIds } = rejection;
    try {
      if (candidateIds.length === 1) {
        await enterpriseService.decideCandidate(candidateIds[0], 'REJECTED', reason);
      } else {
        await enterpriseService.rejectCandidates(candidateIds, reason);
      }
      applyCompletedDecision(candidateIds, 'REJECTED', reason);
      setRejection(null);
      notifyEnterprise(`Đã từ chối ${candidateIds.length} hồ sơ.`);
      void fetchCandidates(true);
    } catch (error) {
      setRejectionError(friendlyErrorMessage(error, 'Không thể từ chối hồ sơ. Vui lòng thử lại.'));
    } finally {
      setRejectionBusy(false);
    }
  };

  const decisionLabel = (decision: string): string => {
    const labels: Record<string, string> = { PENDING: 'Chờ duyệt', ACCEPTED: 'Đã nhận', SUPERSEDED: 'Đã chuyển điều phối', REJECTED: 'Đã từ chối' };
    return labels[decision] || decision;
  };

  const decisionColor = (decision: string): string => {
    const colors: Record<string, string> = {
      PENDING: 'bg-amber-100 text-amber-800',
      ACCEPTED: 'bg-emerald-100 text-emerald-800',
      REJECTED: 'bg-rose-100 text-rose-800',
    };
    return colors[decision] || 'bg-slate-100 text-slate-600';
  };
  const acceptanceCandidate = acceptance?.candidateIds.length === 1
    ? candidates.find(candidate => candidate.id === acceptance.candidateIds[0])
    : undefined;

  return (
    <div className="enterprise-screen space-y-5 pb-12">
      <EnterpriseScreenHeader title="Hồ sơ sinh viên ứng tuyển"
        description="Xem hồ sơ, kiểm tra chỉ tiêu và phản hồi sinh viên." />

      {profileError && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-sm">
          Lỗi tải hồ sơ doanh nghiệp: {profileError}
        </div>
      )}

      <section aria-labelledby="enterprise-candidate-list" className="enterprise-screen-panel overflow-clip">
        <div className="px-4 py-4 sm:px-5">
          <h2 id="enterprise-candidate-list" className="text-lg font-bold tracking-tight">Danh sách hồ sơ</h2>
          <p className="mt-1 text-sm text-[var(--ojt-muted)]">Tiếp nhận từng sinh viên hoặc xử lý nhiều hồ sơ cùng lúc.</p>
        </div>
        <dl aria-label="Thống kê duyệt sinh viên" className="enterprise-screen-metrics grid-cols-2 sm:grid-cols-4">
          {candidateCards.map(({ key, label, valueColor }) => <div key={key} data-priority={key === 'remainingSlots'}
            title={key === 'remainingSlots' ? 'Tính theo chỉ tiêu dùng chung của kỳ OJT' : undefined}>
            <dt className="text-xs font-medium text-[var(--ojt-muted)]">{label}</dt>
            <dd className={`enterprise-metric-value mt-0.5 ${valueColor}`}>{summary ? summary[key].toLocaleString('vi-VN') : '—'}</dd>
          </div>)}
        </dl>
      {/* Tìm theo tên hoặc mã sinh viên, lọc theo năm học, đợt OJT và trạng thái hồ sơ. */}
      <div role="search" aria-label="Bộ lọc hồ sơ ứng tuyển" className="grid min-w-0 grid-cols-1 gap-3 enterprise-screen-toolbar p-4 min-[380px]:grid-cols-2 sm:px-5 xl:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1.2fr)]">
        <div className="min-w-0 min-[380px]:col-span-2 xl:col-span-1">
          <label className={candidateFilterLabel} htmlFor="candidate-search">Tìm sinh viên</label>
          <div className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            id="candidate-search"
            type="search"
            placeholder="Họ tên hoặc mã sinh viên…"
            className={candidateFilterInput + ' pl-10'}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          </div>
        </div>

        <div className="min-w-0">
          <label className={candidateFilterLabel} htmlFor="candidate-academic-year">Năm học</label>
          <select
            id="candidate-academic-year"
            className={candidateFilterInput}
            value={selectedYearId}
            disabled={periodsLoading}
            onChange={(e) => {
              setSelectedYearId(e.target.value);
              setSelectedRoundId('');
              setPage(1);
            }}
          >
            <option value="">{periodsLoading ? 'Đang tải năm học...' : 'Tất cả năm học'}</option>
            {years.map((year) => (
              <option key={year.id} value={year.id}>{year.code}</option>
            ))}
          </select>
        </div>

        <div className="min-w-0">
          <label className={candidateFilterLabel} htmlFor="candidate-period-status">Trạng thái kỳ</label>
          <select
            id="candidate-period-status"
            className={candidateFilterInput}
            value={selectedPeriodStatus}
            disabled={periodsLoading}
            onChange={e => {
              const value = e.target.value;
              const nextStatus = value === 'ACTIVE' || value === 'CLOSED' ? value : '';
              setSelectedPeriodStatus(nextStatus);
              setSelectedRoundId('');
              setPage(1);
            }}
          >
            <option value="">Tất cả trạng thái kỳ</option>
            <option value="ACTIVE">{enterprisePeriodLabels.ACTIVE}</option>
            <option value="CLOSED">{enterprisePeriodLabels.CLOSED}</option>
          </select>
        </div>

        <div className="min-w-0">
          <label className={candidateFilterLabel} htmlFor="candidate-ojt-round">Đợt OJT</label>
          <select
            id="candidate-ojt-round"
            className={candidateFilterInput}
            value={selectedRoundId}
            disabled={periodsLoading || loading}
            onChange={(e) => {
              setSelectedRoundId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả đợt OJT</option>
            {availableRounds.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-0">
          <label className={candidateFilterLabel} htmlFor="candidate-decision-status">Trạng thái hồ sơ</label>
          <select
            id="candidate-decision-status"
            className={candidateFilterInput}
            value={filterStatus}
            onChange={(e) => { setFilterStatus(e.target.value); setPage(1); }}
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="PENDING">Chờ duyệt</option>
            <option value="ACCEPTED">Đã nhận</option>
            <option value="REJECTED">Đã từ chối</option>
          </select>
        </div>
      </div>
      {!loading && reviewSchedules.length > 0 && <div aria-label="Thời hạn duyệt hồ sơ" className="space-y-3 border-b border-slate-100 px-4 py-3">
        {reviewSchedules.map(schedule => <div key={schedule.id} className="min-w-0 space-y-1.5">
          <p className="text-sm font-semibold text-slate-800">{schedule.name}</p>
          <div className="flex flex-col gap-2 text-sm lg:flex-row lg:flex-wrap lg:gap-x-6">
            <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="font-medium text-slate-600">Hạn bắt đầu duyệt:</span>
              <time dateTime={schedule.resultsStartsAt ?? undefined} className="font-bold tabular-nums text-blue-700">{formatRecruitmentDateTime(schedule.resultsStartsAt)}</time>
            </p>
            <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="font-semibold text-slate-800">Hạn kết thúc duyệt:</span>
              <time dateTime={schedule.resultsEndsAt ?? undefined} className="font-bold tabular-nums text-orange-700">{formatRecruitmentDateTime(schedule.resultsEndsAt)}</time>
            </p>
          </div>
        </div>)}
      </div>}
      {(selectable.length>0||selectedIds.size>0)&&<div className="flex flex-wrap items-center justify-between gap-3 border-y border-[var(--enterprise-warm-line)] bg-[var(--enterprise-warm)] px-4 py-3">
        <p className="text-sm text-slate-600">Đã chọn <strong>{selectedIds.size}</strong> hồ sơ</p>
        <div className="flex flex-wrap gap-2">
          {selectedIds.size > 0 && <button type="button" className={workflowSecondary} disabled={decisionBusy}
            onClick={() => setSelectedIds(new Set())}>Bỏ chọn</button>}
          <button type="button" className={workflowSecondary + ' !border-rose-200 !text-rose-700 hover:!bg-rose-50'}
            disabled={!selectedIds.size || decisionBusy || loading} onClick={() => openRejection([...selectedIds])}>
            <XCircle size={16} aria-hidden="true" />Từ chối đã chọn
          </button>
          <button type="button" className={workflowPrimary + ' enterprise-screen-primary active:opacity-90'} disabled={!selectedIds.size || decisionBusy || loading}
            onClick={() => previewAcceptance([...selectedIds])}>
            <CheckCircle2 size={16} aria-hidden="true" />{bulkLoading ? 'Đang kiểm tra…' : 'Nhận đã chọn'}
          </button>
        </div>
      </div>}
      {periodsError && (
        <p role="alert" className="px-4 py-3 text-xs text-rose-700">{periodsError}</p>
      )}

      {/* Giữ các dòng đã tải trong lúc làm mới danh sách hoặc thử lại sau lỗi. */}
      {loading && candidates.length === 0 && (
        <div className="flex items-center justify-center py-16">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 text-orange-500 motion-safe:animate-spin" />
            <p className="text-xs text-slate-500 font-medium">
              Đang tải danh sách ứng viên…
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="p-6 bg-rose-50 text-center">
          <AlertCircle className="w-8 h-8 text-rose-400 mx-auto mb-2" />
          <p className="text-sm text-rose-700 font-medium">{error}</p>
          {candidates.length > 0 && <p className="mt-1 text-xs text-rose-700">Đang giữ danh sách đã tải trước đó để bạn tiếp tục xem.</p>}
          <button
            onClick={()=>void fetchCandidates()}
            disabled={loading}
            className="mt-3 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl transition-colors"
          >
            {loading ? 'Đang tải lại…' : 'Thử lại'}
          </button>
        </div>
      )}

      {loading && candidates.length > 0 && (
        <p role="status" className="border-b border-slate-100 bg-orange-50/70 px-4 py-2 text-xs text-orange-800">
          Đang cập nhật danh sách; dữ liệu đã tải vẫn được giữ trên màn hình.
        </p>
      )}

      {!loading && !error && candidateTotal === 0 && (
        <div className="p-12 text-center">
          <Users className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-500">
            {searchTerm || filterStatus !== 'ALL' ? 'Không tìm thấy ứng viên phù hợp.' : 'Chưa có hồ sơ ứng tuyển trực tiếp nào.'}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            Hồ sơ sinh viên gửi đến doanh nghiệp sẽ hiển thị tại đây.
          </p>
        </div>
      )}

      {filteredCandidates.length > 0 && (
          <div role="region" aria-label="Bảng hồ sơ ứng tuyển" tabIndex={0} className="overflow-x-auto" aria-busy={loading}>
            <table role="table" className="enterprise-screen-table enterprise-list-table w-full min-w-[830px] table-fixed text-left text-sm">
              <thead role="rowgroup" className="text-xs font-semibold">
                <tr role="row">
                  <th role="columnheader" className="w-10 px-2 py-3.5 text-center"><label className="inline-flex items-center gap-2"><input type="checkbox" aria-label="Chọn tất cả hồ sơ có thể duyệt trên trang này" disabled={!selectable.length||decisionBusy||loading} checked={selectable.length>0&&selected.length===selectable.length} ref={node=>{if(node)node.indeterminate=selected.length>0&&selected.length<selectable.length;}} onChange={event=>{const checked=event.target.checked;setSelectedIds(previous=>{const next=new Set(previous);for(const candidate of selectable){if(checked)next.add(candidate.id);else next.delete(candidate.id);}return next;});}}/><span className="enterprise-mobile-select">Chọn tất cả hồ sơ trên trang</span></label></th>
                  <th role="columnheader" className="w-16 px-3 py-3.5 text-center">STT</th>
                  <th role="columnheader" className="w-[25%] px-4 py-3.5">Sinh viên</th>
                  <th role="columnheader" className="w-[22%] px-4 py-3.5">Vị trí</th>
                  <th role="columnheader" className="w-[16%] px-4 py-3.5 text-center">Ngày nhận hồ sơ</th>
                  <th role="columnheader" className="w-[14%] px-4 py-3.5 text-center">Trạng thái</th>
                  <th role="columnheader" className="w-[148px] px-3 py-3.5 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody role="rowgroup" className="divide-y divide-slate-100 font-medium">
                {visibleCandidates.map((c, index) => (
                  <tr key={c.id} role="row" className={selectedIds.has(c.id) ? 'bg-[var(--enterprise-warm)]' : 'hover:bg-slate-50/70'}>
                    <td role="cell" className="px-2 py-4 text-center"><input type="checkbox" aria-label={'Chọn hồ sơ '+c.student.fullName} disabled={!eligible(c)||decisionBusy||loading} checked={eligible(c)&&selectedIds.has(c.id)} onChange={event=>{const checked=event.target.checked;setSelectedIds(previous=>{const next=new Set(previous);if(checked)next.add(c.id);else next.delete(c.id);return next;});}}/></td>
                    <td role="cell" className="px-3 py-4 text-center text-slate-400">
                      {(page - 1) * limit + index + 1}
                    </td>

                    <td role="cell" className="px-4 py-4">
                      <div className="min-w-0">
                        <div className="break-words font-bold text-slate-900">{c.student.fullName}</div>
                        <div className="mt-1 truncate text-[11px] text-slate-400">
                          {[c.student.studentCode, c.student.programName || c.student.programCode].filter(Boolean).join(' / ')}
                        </div>
                      </div>
                    </td>

                    <td role="cell" className="px-4 py-4">
                      <div className="break-words text-slate-700">{c.position.title}</div>
                    </td>

                    <td role="cell" className="px-4 py-4 text-center text-slate-600">
                      {c.introducedAt ? new Date(c.introducedAt).toLocaleDateString('vi-VN') : '—'}
                    </td>

                    <td role="cell" className="px-4 py-4 text-center">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${decisionColor(c.decision)}`}>
                        {decisionLabel(c.decision)}
                      </span>
                      {c.source?.startsWith('QHDN_')&&<p className="mt-1 text-[10px] text-slate-500/90">{c.source==='QHDN_APPLICATION'?'QHDN bổ sung ứng tuyển':'QHDN điều phối'}</p>}
                    </td>

                    <td role="cell" className="px-3 py-4">
                      <div className="flex flex-wrap items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedCandidate(c)}
                          aria-label={`Xem hồ sơ ${c.student.fullName}`}
                          title="Xem hồ sơ"
                          className={candidateIconAction + ' text-[var(--ojt-muted)]'}
                        >
                          <Eye size={14} />
                        </button>
                        {c.decision === 'PENDING' && c.isLatestCoordination && c.canRespond !== false && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleDecision(c.id, 'ACCEPTED')}
                              disabled={decisionBusy || loading}
                              aria-label={`Tiếp nhận ${c.student.fullName}`}
                              title="Tiếp nhận"
                              className={candidateIconAction + ' text-emerald-700'}
                            >
                              {singleLoadingId === c.id ? <Loader2 size={14} className="motion-safe:animate-spin" /> : <Check size={14} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDecision(c.id, 'REJECTED')}
                              disabled={decisionBusy || loading}
                              aria-label={`Từ chối ${c.student.fullName}`}
                              title="Từ chối"
                              className={candidateIconAction + ' text-[var(--ojt-danger)]'}
                            >
                              <X size={14} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
      )}

      {candidateTotal > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 p-4">
          <span className="text-xs font-medium text-slate-500">
            Hiển thị từ {(page - 1) * limit + 1} đến {Math.min(page * limit, candidateTotal)} trong {candidateTotal} hồ sơ
          </span>
          <div className="flex items-center justify-center space-x-3">
          <button
            type="button"
            aria-label="Trang trước"
            onClick={() => setPage(Math.max(1, page - 1))}
            disabled={page <= 1}
            className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-medium text-slate-600">
            Trang <strong>{page}</strong> / <strong>{totalPages}</strong>
          </span>
          <button
            type="button"
            aria-label="Trang sau"
            onClick={() => setPage(Math.min(totalPages, page + 1))}
            disabled={page >= totalPages}
            className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          </div>
        </div>
      )}
      </section>

      {acceptance&&acceptanceMode==='single'&&<WorkflowModal title="Xác nhận tiếp nhận sinh viên" subtitle="Rà soát hồ sơ và chỉ tiêu tiếp nhận trước khi hoàn tất." busy={acceptanceBusy} onClose={()=>setAcceptance(null)}>
        <form className="space-y-5" onSubmit={event=>{event.preventDefault();void confirmAcceptance();}}>
          <section className="space-y-5 rounded-2xl border border-[var(--enterprise-card-border)] bg-white p-4 sm:p-5" aria-label="Thông tin tiếp nhận sinh viên">
            <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-4">
              <div className="min-w-0">
                <h3 className="font-bold text-slate-900">{acceptanceCandidate?.student.fullName ?? 'Sinh viên'}</h3>
                <p className="mt-1 text-xs font-medium tracking-wide text-slate-500">{acceptanceCandidate?.student.studentCode ?? '—'}</p>
              </div>
              <span className="shrink-0 rounded-full bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-800">Chờ duyệt</span>
            </div>
            <dl className="grid items-stretch gap-3 sm:grid-cols-2">
              <div className="flex min-h-20 flex-col justify-center rounded-xl border border-slate-200 bg-white p-3.5"><dt className="text-xs font-semibold text-slate-500">Vị trí ứng tuyển</dt><dd className="mt-1 break-words text-sm font-semibold leading-5 text-slate-800">{acceptanceCandidate?.position.title ?? '—'}</dd></div>
              <div className="flex min-h-20 flex-col justify-center rounded-xl border border-slate-200 bg-white p-3.5"><dt className="text-xs font-semibold text-slate-500">Đợt OJT</dt><dd className="mt-1 break-words text-sm font-semibold leading-5 text-slate-800">{acceptance.semesters.map(semester=>semester.name).join(', ') || '—'}</dd></div>
            </dl>
            {acceptance.semesters.map(semester=><div key={semester.ojtSemesterId} className="rounded-xl border border-[var(--enterprise-card-border)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-800">Chỉ tiêu · {semester.name}</h4>
                <span className={`text-xs font-semibold ${semester.excessCount ? 'text-orange-700' : 'text-emerald-700'}`}>
                  {semester.excessCount ? `Vượt ${semester.excessCount} sinh viên` : 'Trong chỉ tiêu'}
                </span>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { label: 'Chỉ tiêu', value: semester.capacity },
                  { label: 'Đã nhận', value: semester.currentCount },
                  { label: 'Sau khi duyệt', value: semester.afterCount },
                  { label: 'Vượt', value: semester.excessCount },
                ].map(item=><div key={item.label} className="rounded-lg border border-[var(--enterprise-card-border)] bg-slate-50 px-3 py-3">
                  <dt className="text-xs text-slate-500">{item.label}</dt>
                  <dd className={`mt-1 text-xl font-extrabold tabular-nums ${item.label==='Vượt'&&item.value?'text-orange-700':'text-[var(--ojt-accent)]'}`}>{item.value}</dd>
                </div>)}
              </dl>
            </div>)}
          </section>
          {acceptance.overCapacity&&<label className="flex cursor-pointer items-start gap-3 rounded-xl border border-orange-300 bg-orange-50 p-4 text-sm leading-relaxed text-orange-950"><input type="checkbox" className="mt-0.5" checked={allowOverCapacity} disabled={acceptanceBusy} onChange={event=>setAllowOverCapacity(event.target.checked)}/><span>Tôi đồng ý tiếp nhận sinh viên này vượt chỉ tiêu doanh nghiệp.</span></label>}
          {acceptanceError&&<p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{acceptanceError}</p>}
          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <button type="button" className={workflowSecondary+' min-h-11 px-5'} disabled={acceptanceBusy} onClick={()=>setAcceptance(null)}>Quay lại</button>
            <button type="submit" className={workflowPrimary+' min-h-11 px-5 shadow-sm'} disabled={acceptanceBusy||(acceptance.overCapacity&&!allowOverCapacity)}>{acceptanceBusy?'Đang tiếp nhận…':acceptance.overCapacity?'Xác nhận nhận vượt chỉ tiêu':'Xác nhận tiếp nhận'}</button>
          </div>
        </form>
      </WorkflowModal>}
      {acceptance&&acceptanceMode==='bulk'&&<WorkflowModal wide scrollable title={`Xác nhận tiếp nhận ${acceptance.totalSelected} sinh viên`} busy={bulkLoading} onClose={()=>setAcceptance(null)}>
        <form className="space-y-4" onSubmit={event=>{event.preventDefault();void confirmAcceptance();}}>
          <p className="text-sm text-slate-600">Chỉ tiêu ban đầu được giữ nguyên. Sinh viên được duyệt nhận sẽ được tính vào số thực nhận của doanh nghiệp.</p>
          <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="bg-slate-50 text-slate-500"><tr>{['Đợt OJT','Chỉ tiêu','Đã nhận','Đang chọn','Sau khi nhận','Vượt chỉ tiêu'].map(label=><th key={label} className="p-2.5">{label}</th>)}</tr></thead><tbody>{acceptance.semesters.map(semester=><tr key={semester.ojtSemesterId} className="border-t border-slate-100"><td className="p-2.5 font-medium">{semester.name}</td><td className="p-2.5 tabular-nums">{semester.capacity}</td><td className="p-2.5 tabular-nums">{semester.currentCount}</td><td className="p-2.5 tabular-nums">{semester.selectedCount}</td><td className="p-2.5 font-semibold tabular-nums">{semester.afterCount}</td><td className={'p-2.5 font-semibold tabular-nums '+(semester.excessCount?'text-orange-700':'text-slate-500')}>{semester.excessCount} sinh viên</td></tr>)}</tbody></table></div>
          {acceptance.overCapacity&&<label className="flex items-start gap-3 rounded-xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-900"><input type="checkbox" className="mt-0.5" checked={allowOverCapacity} disabled={bulkLoading} onChange={event=>setAllowOverCapacity(event.target.checked)}/><span>Tôi đồng ý nhận vượt chỉ tiêu theo số lượng chênh lệch hiển thị ở trên.</span></label>}
          {acceptanceError&&<p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{acceptanceError}</p>}
          <div className="flex justify-end gap-2"><button type="button" className={workflowSecondary} disabled={bulkLoading} onClick={()=>setAcceptance(null)}>Hủy</button><button type="submit" className={workflowPrimary} disabled={bulkLoading||(acceptance.overCapacity&&!allowOverCapacity)}>{bulkLoading?'Đang tiếp nhận…':acceptance.overCapacity?'Đồng ý nhận vượt chỉ tiêu':'Xác nhận tiếp nhận'}</button></div>
        </form>
      </WorkflowModal>}
      {rejection && <WorkflowModal scrollable
        title={`Từ chối ${rejection.candidateIds.length} hồ sơ`}
        subtitle={rejection.studentName}
        busy={rejectionBusy}
        onClose={() => setRejection(null)}>
        <form onSubmit={submitRejection} className="min-h-0 space-y-4 overflow-y-auto overscroll-contain">
          {rejection.candidateIds.length > 1 && <p className="text-sm text-slate-600">Lý do này áp dụng cho tất cả hồ sơ đã chọn.</p>}
          <label className="block space-y-1.5 text-sm font-semibold text-slate-800">
            <span>Lý do từ chối</span>
            <textarea className={workflowInput} rows={4} required maxLength={300} disabled={rejectionBusy}
              placeholder="Nhập lý do từ chối…" value={rejectionReason} onChange={event => setRejectionReason(event.target.value)} />
            <span className="block text-right text-xs font-normal tabular-nums text-slate-500">{rejectionReason.length}/300</span>
          </label>
          {rejectionError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{rejectionError}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={workflowSecondary} disabled={rejectionBusy} onClick={() => setRejection(null)}>Hủy</button>
            <button type="submit" className={workflowPrimary + ' !bg-rose-600 hover:!bg-rose-700'} disabled={rejectionBusy || !rejectionReason.trim()}>
              {rejectionBusy ? 'Đang từ chối…' : 'Xác nhận từ chối'}
            </button>
          </div>
        </form>
      </WorkflowModal>}
      {selectedCandidate && <CandidateDetailModal
        key={selectedCandidate.id}
        candidate={selectedCandidate}
        busy={decisionBusy}
        decisionLabel={decisionLabel(selectedCandidate.decision)}
        onClose={() => setSelectedCandidate(null)}
        onDecision={decision => handleDecision(selectedCandidate.id, decision)}
      />}
    </div>
  );
};

export default EnterpriseCandidates;
