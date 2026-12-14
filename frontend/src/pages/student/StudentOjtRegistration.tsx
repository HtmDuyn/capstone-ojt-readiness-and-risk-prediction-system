import {RecruitmentRequirements} from '@/components/common/RecruitmentRequirements';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Building2, ChevronRight, MapPin, Search, Send, BriefcaseBusiness, Inbox, AlertCircle, RefreshCw, Mail, Phone, UserRound, Clock3, Gift, Sparkles } from 'lucide-react';
import { useStudentPortal } from '@/contexts/StudentPortalContext';
import { useStudentResource } from '@/hooks/student/useStudentResource';
import { ApiError, allStudentPages, getStudentOjtRegistration, studentGet, studentQuery } from '@/services/studentService';
import { buttonClass, dateText, Empty, handleStudentTabKey, inputClass, Pagination, ResourceState, StudentPage } from '@/components/student/PortalUI';
import { StudentCvCard } from '@/components/student/StudentCvCard';
import { StudentJobMatches } from '@/components/student/StudentJobMatches';
import { StudentDialog } from '@/components/student/StudentDialog';
import { OjtApplicationDialog } from '@/components/student/OjtApplicationDialog';
import { ApplicationStatusNotice } from '@/components/student/ApplicationStatusNotice';
import { StudentApplicationRecord, type StudentApplication } from '@/components/student/StudentApplicationRecord';
import { studentApplicationState } from '@/utils/student/applicationStatus';
import { notifyStudent } from '@/utils/student/studentToast';
import { explainOjtBlockers, workModeText, type Opportunity, type PartnerCompany } from '@/utils/student/ojt';
import type { CV, Page } from '@/types/student/portal';
import { subscribeVisibleRefresh } from '@/utils/shared/visibleRefresh';

type RegistrationWindow = {
  id: number; name: string; startsAt: string; endsAt: string; status: string;
  ojtSemesterId: number; recruitmentRoundId?: number | null;
  semester?: { id: number; name: string; code?: string };
  period?: { id: number; name: string };
  roundOngoing: boolean;
  isApplicationOpen?: boolean;
  applicationStatus?: 'OPEN' | 'UPCOMING' | 'CLOSED';
  canSubmit?: boolean; blockingReasons?: string[]; blockingMessages?: string[];
};
type OpportunityResults = Page<Opportunity> & { blockers: string[] };

function indexCompanies(items: Opportunity[]) {
  const byId = new Map<number, {company: PartnerCompany; positions: Opportunity[]; remaining: number}>();
  for (const item of items) {
    const group = byId.get(item.company.id);
    if (group) {
      group.company = item.company;
      group.positions.push(item);
      group.remaining += item.remainingSlots;
    } else {
      byId.set(item.company.id, {company: item.company, positions: [item], remaining: item.remainingSlots});
    }
  }
  const groups = Array.from(byId.values(), group => ({
    ...group,
    searchText: [group.company.name, group.company.industry, group.company.address,
      ...group.positions.map(position => position.title)].join(' ').toLocaleLowerCase(),
  }));
  return {byId, groups, companies: groups.map(group => group.company)};
}

function RegistrationContent() {
  const { profile, semesterId, revision, refreshing: profileRefreshing } = useStudentPortal();
  const [windowChoice, setWindowChoice] = useState('auto');
  const [search, setSearch] = useState('');
  const [companyPage, setCompanyPage] = useState(1);
  const [applicationPage, setApplicationPage] = useState(1);
  const [detailCompany, setDetailCompany] = useState<PartnerCompany | null>(null);
  const [applying, setApplying] = useState(false);
  const [initialPosition, setInitialPosition] = useState<Opportunity>();
  const [savedCv, setSavedCv] = useState<CV | null>(null);
  const [cvBusy, setCvBusy] = useState(false);
  const [matchingBusy, setMatchingBusy] = useState(false);
  const [matchesOpen, setMatchesOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'apply' | 'records'>('apply');
  const [recordsRequested, setRecordsRequested] = useState(false);
  const [submissionRefresh, setSubmissionRefresh] = useState(false);
  const submissionRefreshStarted = useRef(false);
  const scope = String(profile?.id ?? 'none');
  const windows = useStudentResource(profile ? 'ojt-started-qhdn-rounds:' + scope : null,
    (signal) => allStudentPages<RegistrationWindow>('/ojt-registration-windows?view=rounds', signal), { snapshot: true });
  const applications = useStudentResource(recordsRequested && profile ? 'ojt-applications:' + scope + ':' + applicationPage : null,
    (signal) => studentGet<Page<StudentApplication>>('/job-applications' + studentQuery({ page: applicationPage, limit: 20 }), signal), { snapshot: true });
  const rounds = windows.data ?? [];
  const chosenWindow = rounds.find(item => String(item.id) === windowChoice) ?? rounds[0];
  useEffect(() => {
    if (windowChoice === 'auto' && chosenWindow && !windows.pending) setWindowChoice(String(chosenWindow.id));
  }, [windowChoice, chosenWindow?.id, windows.pending]);
  const applicationSemesterId = chosenWindow?.ojtSemesterId ?? semesterId;
  const currentStatus = useStudentResource(profile && applicationSemesterId != null && !windows.loading && !windows.error ? `ojt-current-status:${scope}:${applicationSemesterId}` : null,
    async signal => {
      if (!profile || applicationSemesterId == null) return null;
      // QHDN điều phối theo hồ sơ OJT của cả kỳ, kể cả khi không có đơn ứng tuyển liên kết.
      const registration = await getStudentOjtRegistration(profile.id, applicationSemesterId, signal);
      const coordination = registration?.coordination;
      if (coordination) {
        const status = { status: coordination.decision, company: coordination.company, position: coordination.position, coordination };
        if (studentApplicationState(status) !== 'unknown') return status;
      }
      const applications = await studentGet<Page<StudentApplication>>('/job-applications' + studentQuery({ page: 1, limit: 1, ojtSemesterId: applicationSemesterId }), signal);
      return applications.items[0] ?? null;
    });
  const current = currentStatus.data;
  const currentState = current ? studentApplicationState(current) : null;
  const applicationLocked = currentState === 'pending' || currentState === 'accepted';
  const windowAccessKey = (windows.data ?? []).map(item => `${item.id}:${item.applicationStatus}:${item.canSubmit}:${item.blockingReasons?.join(',')}`).join(';');
  const opportunities = useStudentResource<OpportunityResults>(profile && chosenWindow && !windows.loading && !windows.error ? 'ojt-opportunities:' + scope + ':' + (chosenWindow?.id ?? 'all') + ':' + windowAccessKey : null,
    async signal => {
      const loadAll = async (windowId?: number) => {
        const items: Opportunity[] = []; let result: OpportunityResults;
        for (let page = 1; ; page++) {
          result = await studentGet<OpportunityResults>('/students/me/opportunities' + studentQuery({ windowId, page, limit: 100 }), signal);
          items.push(...result.items);
          if (items.length >= result.total) return { ...result, items };
          if (!result.items.length) throw new ApiError('Chưa tải đủ danh sách vị trí tuyển dụng. Vui lòng thử lại.', 502, 'STUDENT_API_CONTRACT_MISMATCH');
        }
      };
      const selected = await loadAll(chosenWindow.id);
      return {...selected, items:selected.items.map(item=>({...item,applicationWindowId:chosenWindow.id}))};
    }, { snapshot: true });
  const {byId, groups, companies} = useMemo(() => indexCompanies(opportunities.data?.items ?? []), [opportunities.data?.items]);
  const query = search.trim().toLocaleLowerCase();
  const filteredCompanies = useMemo(() => groups.filter(group => group.searchText.includes(query)), [groups, query]);
  const currentCompanyPage = Math.min(companyPage, Math.max(1, Math.ceil(filteredCompanies.length / 20)));
  const applicationItems = applications.data?.items ?? [];
  const cv = savedCv ?? profile?.cv ?? null;
  const displayedSchedule = chosenWindow;
  const chosenWindowIsOpen = !!chosenWindow?.roundOngoing && chosenWindow.status === 'OPEN'
    && Date.now() < new Date(chosenWindow.endsAt).getTime();
  const canApply = chosenWindowIsOpen && !applicationLocked && !currentStatus.loading && !currentStatus.error && !profileRefreshing && !submissionRefresh && !windows.loading && !windows.error && !opportunities.loading && !opportunities.error && !!opportunities.data?.items.some((item) => item.canApply);
  useEffect(() => {
    if (!submissionRefresh) return;
    if (windows.pending || opportunities.pending || currentStatus.pending) submissionRefreshStarted.current = true;
    else if (submissionRefreshStarted.current) {
      submissionRefreshStarted.current = false;
      setSubmissionRefresh(false);
    }
  }, [submissionRefresh, windows.pending, opportunities.pending, currentStatus.pending]);
  const refreshRecruitment = () => { windows.reload(); opportunities.reload(); applications.reload(); currentStatus.reload(); };
  const refreshRef = useRef(refreshRecruitment);
  const pauseRefresh = useRef(false);
  refreshRef.current = refreshRecruitment;
  pauseRefresh.current = applying || cvBusy || matchingBusy || windows.pending || opportunities.pending || applications.pending || currentStatus.pending;
  const previousRevision = useRef(revision);
  useEffect(() => {
    if (previousRevision.current === revision) return;
    previousRevision.current = revision;
    refreshRef.current();
  }, [revision]);
  useEffect(() => subscribeVisibleRefresh(() => refreshRef.current(), {
    interval: 60_000, canRefresh: () => !pauseRefresh.current,
  }), [scope]);
  const openApplication = (position?: Opportunity) => {
    if (!canApply) return;
    setMatchesOpen(false);
    setInitialPosition(position); setDetailCompany(null); setApplying(true);
  };
  useEffect(() => { if (applicationLocked) setApplying(false); }, [applicationLocked]);
  const viewApplications = () => { setActiveTab('records'); setRecordsRequested(true); };
  const reapply = () => {
    setActiveTab('apply');
    requestAnimationFrame(() => document.getElementById('apply-panel')?.scrollIntoView({ block: 'start' }));
  };
  const viewMatchesButton = (
    <button type="button" aria-haspopup="dialog" disabled={!chosenWindow} onClick={() => setMatchesOpen(true)} className="student-secondary inline-flex items-center justify-center gap-2 text-sm disabled:opacity-50">
      <Sparkles size={17} aria-hidden="true" />Xem top 5
    </button>
  );
  return (
    <div className="space-y-4">
      <ResourceState loading={currentStatus.loading} refreshing={false} error={currentStatus.error} retry={currentStatus.reload} />
      {current && activeTab === 'apply' && <div aria-live="polite"><ApplicationStatusNotice application={current} /></div>}
      <section className="student-panel p-4 sm:p-5">
        <div role="tablist" aria-label="OJT và hồ sơ ứng tuyển" className="student-tabs" onKeyDown={handleStudentTabKey}>
          <button type="button" role="tab" id="apply-tab" aria-controls="apply-panel" aria-selected={activeTab === 'apply'} tabIndex={activeTab === 'apply' ? 0 : -1} onClick={() => setActiveTab('apply')}>Ứng tuyển thực tập</button>
          <button type="button" role="tab" id="records-tab" aria-controls="records-panel" aria-selected={activeTab === 'records'} tabIndex={activeTab === 'records' ? 0 : -1} onClick={() => { setActiveTab('records'); setRecordsRequested(true); }}>Hồ sơ ứng tuyển của tôi</button>
        </div>
        <div role="tabpanel" id="apply-panel" aria-labelledby="apply-tab" hidden={activeTab !== 'apply'} className="space-y-5 pt-5">
        <div className="student-panel-subtle grid gap-3 p-3 sm:grid-cols-2 sm:items-center sm:p-4">
          <dl className="min-w-0 space-y-2 text-sm">
            <dt className="font-medium text-slate-600">Học kỳ đang diễn ra</dt>
            <dd className="font-semibold text-slate-900">{profile?.systemCurrentAcademicPeriod?.name ?? (profile ? 'Chưa có học kỳ đang diễn ra' : 'Đang tải…')}</dd>
          </dl>
          <label className="block min-w-0 space-y-2 text-sm font-medium text-slate-600">Đợt đăng ký
          <select aria-label="Chọn đợt đăng ký" className={inputClass + ' bg-white'} value={chosenWindow?.id ?? 'all'} disabled={windows.loading} onChange={(event) => { setWindowChoice(event.target.value); setCompanyPage(1); setSearch(''); }}>
              {!rounds.length && <option value="all">Chưa có đợt đăng ký</option>}
              {rounds.map(item => <option key={item.id} value={item.id}>{item.name} ({item.roundOngoing ? 'Đang diễn ra' : 'Đã đóng'})</option>)}
            </select>
          </label>
        </div>
        <ResourceState loading={windows.loading} refreshing={windows.refreshing} error={windows.error} retry={windows.reload} />
        <div className="student-panel-warm flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          {displayedSchedule && <div className="space-y-2 text-sm text-slate-600">
            <p className={`inline-flex items-center rounded-lg px-3 py-1 text-xs font-semibold ${chosenWindowIsOpen ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{chosenWindowIsOpen ? 'Đang nhận hồ sơ' : 'Đã đóng nhận hồ sơ'}</p>
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs sm:text-sm"><p>Bắt đầu <strong className="text-slate-800">{dateText(displayedSchedule.startsAt)}</strong></p><p>Hạn nộp <strong className="text-orange-700">{dateText(displayedSchedule.endsAt)}</strong></p></div>
          </div>}
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto sm:justify-end">
            <button type="button" onClick={() => openApplication()} disabled={!canApply} title={currentState === 'pending' ? 'Hồ sơ đang đợi duyệt, chưa thể đăng ký thêm' : currentState === 'accepted' ? `Đã được ${current?.company.name} tiếp nhận` : !canApply ? 'Chỉ vị trí thuộc đợt OJT đủ điều kiện mới nhận đơn' : undefined} className={buttonClass + ' inline-flex items-center justify-center gap-2'}><Send size={17} aria-hidden="true" />Nộp đơn đăng ký OJT</button>
            {viewMatchesButton}
          </div>
        </div>
        {canApply && <p role="status" className="text-sm font-medium text-emerald-700">Bạn đủ điều kiện nộp đơn ứng tuyển trong {chosenWindow?.name || 'các đợt đang nhận hồ sơ'}.</p>}
        {!chosenWindow && <p role="status" className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-900">Chưa có đợt tuyển dụng đã mở phù hợp.</p>}
        {!opportunities.pending && !opportunities.error && <p className="text-sm leading-relaxed text-slate-500">Mỗi lần chỉ được nộp một hồ sơ. Khi doanh nghiệp từ chối, bạn được chọn vị trí khác, kể cả trong cùng tin và cùng doanh nghiệp nếu còn hạn. Không được nộp lại đúng vị trí đã ứng tuyển trong tin đó. Sinh viên đã có điểm hoặc đã pass OJT không được nộp mới.</p>}
      <div className="student-section-divider pt-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
          <div><h2 className="text-lg font-semibold">Doanh nghiệp liên kết</h2>
          <p className="student-muted mt-1 text-sm">{companies.length} doanh nghiệp, {opportunities.data?.total ?? 0} vị trí {chosenWindow ? 'trong đợt đã chọn' : 'đang tuyển'}</p>
          </div>
          <label className="relative block sm:w-80"><Search size={17} className="absolute left-3 top-3 text-slate-400" /><input className={inputClass + ' rounded-xl py-2.5 pl-10'} aria-label="Tìm doanh nghiệp hoặc vị trí" placeholder="Tìm doanh nghiệp, vị trí, địa điểm..." value={search} onChange={(event) => { setSearch(event.target.value); setCompanyPage(1); }} /></label>
        </div>
        <ResourceState loading={opportunities.loading} refreshing={opportunities.refreshing} error={opportunities.error} retry={opportunities.reload} />
        {!opportunities.pending && !opportunities.error && !filteredCompanies.length && <Empty>{search ? 'Không tìm thấy doanh nghiệp phù hợp.' : chosenWindow ? 'Đợt này chưa có tin tuyển dụng phù hợp.' : 'Hiện chưa có tin tuyển dụng đã công bố và còn hạn.'}</Empty>}
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filteredCompanies.slice((currentCompanyPage - 1) * 20, currentCompanyPage * 20).map(({company, positions, remaining}) => {
            return <article key={company.id} className="student-panel flex min-h-full w-full flex-col p-4">
              <div className="mb-4 flex min-w-0 items-start gap-3"><div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-orange-100 to-amber-50 text-orange-700 ring-1 ring-orange-100"><Building2 size={22} /></div><div className="min-w-0"><h3 className="break-words font-bold leading-snug text-slate-900">{company.name}</h3><p className="mt-1 inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">{company.industry || 'Doanh nghiệp liên kết OJT'}</p></div></div>
              <p className="mb-3 flex items-start gap-2 text-sm leading-relaxed text-slate-500"><MapPin size={16} className="mt-0.5 shrink-0 text-slate-400" />{company.address || positions[0]?.location || 'Địa điểm chưa cập nhật'}</p>
              <div className="mb-4 flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2.5"><span className="text-xs font-medium text-slate-600">{positions.length} vị trí</span><span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">{chosenWindow?.roundOngoing ? `${remaining} chỗ trống` : 'Đã đóng'}</span></div>
              <button type="button" onClick={() => setDetailCompany(company)} className="student-secondary mt-auto flex items-center justify-between text-sm">Xem vị trí<ChevronRight size={17} aria-hidden="true" /></button>
            </article>;
          })}
        </div>
        {filteredCompanies.length > 20 && <Pagination page={currentCompanyPage} total={filteredCompanies.length} onChange={setCompanyPage} />}
      </div>
        </div>

        <div role="tabpanel" id="records-panel" aria-labelledby="records-tab" hidden={activeTab !== 'records'} className="min-w-0 space-y-5 pt-5">
          <section aria-labelledby="submitted-applications-title" className="space-y-4">
            <header className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="student-panel-warm grid size-10 shrink-0 place-items-center text-[var(--student-accent)]">
                  <BriefcaseBusiness size={20} aria-hidden="true" />
                </span>
                <h2 id="submitted-applications-title" className="text-lg font-semibold">Hồ sơ đã nộp</h2>
              </div>
              {viewMatchesButton}
            </header>
            {current && activeTab === 'records' && (
              <div aria-live="polite"><ApplicationStatusNotice application={current} /></div>
            )}
            {applications.loading && (
              <div role="status" aria-label="Đang tải hồ sơ đã nộp" className="space-y-3 motion-safe:animate-pulse">
                {[0, 1, 2].map((i) => <div key={i} className="student-panel-subtle h-20" />)}
              </div>
            )}
            {applications.error && (
              <div role="alert" className="student-panel-warm flex items-start gap-3 p-4">
                <AlertCircle size={20} className="mt-0.5 shrink-0 text-[var(--student-accent)]" aria-hidden="true" />
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold">Không thể tải danh sách hồ sơ</h3>
                  <p className="student-muted mt-1 text-sm">Đã xảy ra sự cố khi tải dữ liệu. Vui lòng thử lại.</p>
                  <button type="button" onClick={applications.reload} className="student-secondary mt-3 inline-flex items-center gap-2 bg-white text-sm">
                    <RefreshCw size={15} aria-hidden="true" />
                    Thử lại
                  </button>
                </div>
              </div>
            )}
            {!applications.loading && !applications.error && !applicationItems.length && (
              <div className="student-panel-subtle student-muted flex flex-col items-center px-4 py-8 text-center">
                <Inbox size={24} aria-hidden="true" />
                <p className="mt-2 text-sm font-semibold">Bạn chưa có hồ sơ ứng tuyển nào</p>
              </div>
            )}
            {applicationItems.length > 0 && (
              <ul className="space-y-3">
                {applicationItems.map((application) => (
                  <li key={application.id}>
                    <StudentApplicationRecord
                      application={application}
                      onReapply={applicationLocked ? undefined : reapply}
                      canReapply={canApply}
                    />
                  </li>
                ))}
              </ul>
            )}
            {applications.refreshing && <p role="status" className="student-muted text-xs">Đang cập nhật hồ sơ ứng tuyển…</p>}
            {(applications.data?.total ?? 0) > 20 && <Pagination page={applicationPage} total={applications.data!.total} onChange={setApplicationPage} disabled={applications.pending} />}
          </section>
          {recordsRequested && <StudentCvCard embedded cv={cv} onBusyChange={setCvBusy} onProfileUpdated={refreshRecruitment} onUploaded={(uploaded) => { setSavedCv(uploaded); refreshRecruitment(); }} />}
        </div>
      </section>

      {matchesOpen && chosenWindow && (
        <StudentDialog title="Gợi ý vị trí thực tập" onClose={() => setMatchesOpen(false)} busy={matchingBusy} wide>
          <StudentJobMatches
            key={`${scope}:${chosenWindow.id}:${cv?.id ?? 'no-cv'}`}
            windowId={chosenWindow.id}
            cvFileId={cv?.id ?? null}
            opportunities={opportunities.data?.items ?? []}
            onApply={openApplication}
            onBusyChange={setMatchingBusy}
          />
        </StudentDialog>
      )}
      {detailCompany && <StudentDialog title={detailCompany.name} onClose={() => setDetailCompany(null)} wide>
        <div className="space-y-6">
          <section className="student-panel-subtle relative isolate overflow-hidden p-4 sm:p-5" aria-label="Thông tin doanh nghiệp">
            <div aria-hidden="true" className="absolute -right-8 -top-12 -z-10 size-40 rounded-full bg-blue-100/60" />
            <div className="flex min-w-0 items-start gap-4"><span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white text-blue-700 shadow-sm ring-1 ring-blue-100"><Building2 size={27} aria-hidden="true" /></span><div className="min-w-0"><span className="inline-flex rounded-full bg-blue-100 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-blue-800">{detailCompany.industry || 'Doanh nghiệp liên kết OJT'}</span><p className="mt-3 flex items-start gap-2 text-sm leading-relaxed text-slate-600"><MapPin size={16} className="mt-0.5 shrink-0 text-blue-600" aria-hidden="true" />{detailCompany.address || 'Chưa cập nhật địa chỉ'}</p></div></div>
            <dl className="mt-5 grid gap-2 sm:grid-cols-3">
              {[{label:'Người liên hệ',value:detailCompany.contactPersonName,icon:UserRound},{label:'Email',value:detailCompany.contactEmail,icon:Mail},{label:'Điện thoại',value:detailCompany.contactPhone,icon:Phone}].map(({label,value,icon:Icon})=><div key={label} className="flex min-w-0 items-start gap-2.5 rounded-xl border border-white/80 bg-white/80 p-3"><Icon size={16} className="mt-0.5 shrink-0 text-slate-400" aria-hidden="true"/><div className="min-w-0"><dt className="text-[11px] font-medium text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm font-semibold text-slate-800">{value || 'Chưa cập nhật'}</dd></div></div>)}
            </dl>
          </section>
          <div className="flex flex-wrap items-end justify-between gap-2"><div><p className="text-xs font-bold uppercase tracking-[.12em] text-orange-600">Cơ hội thực tập</p><h3 className="mt-1 text-xl font-bold tracking-tight text-slate-900">{chosenWindow?.roundOngoing ? 'Vị trí đang tuyển' : 'Vị trí đã tuyển'}</h3></div><span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">{byId.get(detailCompany.id)?.positions.length ?? 0} vị trí</span></div>
          <div className="grid gap-4 xl:grid-cols-2">
          {byId.get(detailCompany.id)?.positions.map((item) => <article key={`${item.postId}:${item.id}`} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-blue-200 hover:shadow-md">
            <div className="border-b border-slate-100 bg-slate-50/70 p-4 sm:p-5"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-[11px] font-bold uppercase tracking-wide text-blue-700">{item.post.title}</p><h4 className="mt-1 break-words text-lg font-bold leading-snug text-slate-900">{item.title}</h4></div><span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${item.remainingSlots>0?'bg-emerald-100 text-emerald-800':'bg-slate-200 text-slate-600'}`}>{chosenWindow?.roundOngoing ? `${item.remainingSlots} chỗ` : 'Đã đóng'}</span></div>
              <div className="mt-3 flex flex-wrap gap-2"><span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600"><MapPin size={13} aria-hidden="true"/>{item.location || detailCompany.address || 'Chưa cập nhật địa điểm'}</span><span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600">{workModeText(item.workMode)}</span><span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600"><Clock3 size={13} aria-hidden="true"/>Hạn: {item.post.deadlineAt ? dateText(item.post.deadlineAt) : 'Theo đợt'}</span></div>
            </div>
            <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5"><p className="whitespace-pre-line text-sm leading-relaxed text-slate-600">{item.description || item.post.content || 'Thông tin mô tả đang được cập nhật.'}</p>
              {<div className="space-y-3"><RecruitmentRequirements value={item}/>{item.post.benefits&&<div className="rounded-xl bg-emerald-50/70 p-3.5"><h5 className="flex items-center gap-1.5 text-xs font-bold text-emerald-900"><Gift size={14} aria-hidden="true"/>Quyền lợi</h5><p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-slate-600">{item.post.benefits}</p></div>}</div>}
              {item.post.applicationInstructions&&<details className="rounded-xl border border-slate-200"><summary className="cursor-pointer px-3.5 py-2.5 text-xs font-semibold text-slate-700">Cách ứng tuyển</summary><p className="border-t border-slate-100 px-3.5 py-3 text-sm leading-relaxed text-slate-600">{item.post.applicationInstructions}</p></details>}
              {!item.canApply&&<p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-900">{explainOjtBlockers(item.blockers)}</p>}
              <button type="button" disabled={!canApply || !item.canApply} onClick={() => openApplication(item)} className={buttonClass + ' mt-auto inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl shadow-sm disabled:shadow-none'}><Send size={16} aria-hidden="true"/>Ứng tuyển vị trí này</button>
            </div>
          </article>)}
          </div>
        </div>
      </StudentDialog>}
      {applying && profile && <OjtApplicationDialog profile={profile} companies={companies} opportunities={opportunities.data?.items ?? []} initialPosition={initialPosition} cv={cv} onUploaded={setSavedCv} onClose={() => setApplying(false)} onSubmitted={() => { setSubmissionRefresh(true); setApplying(false); setApplicationPage(1); viewApplications(); notifyStudent('Đã gửi hồ sơ đến doanh nghiệp. Theo dõi kết quả tại mục Hồ sơ đã nộp.'); refreshRecruitment(); }} />}
    </div>
  );
}

export default function StudentOjtRegistration() {
  const { profile } = useStudentPortal();
  return <StudentPage title="OJT & hồ sơ ứng tuyển" description="Khám phá doanh nghiệp liên kết, quản lý CV và theo dõi đơn đăng ký thực tập." needsSemester={false} showSemesterInBanner={false} compactTopSpacing>
    <RegistrationContent key={profile?.id} />
  </StudentPage>;
}
