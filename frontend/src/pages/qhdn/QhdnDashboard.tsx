import { loadAllPages } from "@/utils/shared/loadAllPages";
import { errorMessage, Notice } from "@/components/qhdn/QhdnUi";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, CalendarDays, ChartArea, List, RefreshCw } from "lucide-react";
import { AcademicPeriodFilter } from "@/components/qhdn/StudentWorkflowUi";
import { QhdnPageHeader } from "@/components/qhdn/QhdnPageHeader";
import { useQhdnAcademicPeriods } from "@/hooks/qhdn/useQhdnAcademicPeriods";
import { useNearViewport } from "@/hooks/shared/useNearViewport";
import { missingRecruitmentRounds } from "@/utils/shared/recruitmentSchedule";
import {
  listCoordinations,
  getDashboardPlacementSummary,
  getQhdnDashboardSummary,
} from "@/services/qhdnService";
import type { QhdnDashboardSummary, DashboardPlacementSummary } from '@/utils/qhdn/qhdnDashboard';
import { OjtPipelineChart, EnterpriseQuotaChart } from "@/components/qhdn/QhdnDashboardCharts";
import type {
  CoordinationItem,
} from "@/types/qhdn/qhdnTypes";
import { useQhdnCacheRefresh } from '@/hooks/qhdn/useQhdnCacheRefresh';

export const QhdnDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [cacheRevision,setCacheRevision]=useState(0);
  useQhdnCacheRefresh(['/qhdn/placements/summary:','/qhdn/dashboard/summary:','/companies:','/ojt-coordinations:'],()=>setCacheRevision(value=>value+1),300);

  const catalog = useQhdnAcademicPeriods("", false, true);
  const selectedSemesterId = catalog.ojtSemesterId;
  const selectedSemesterName = catalog.selectedPeriod?.name || "—";
  const [placementStats, setPlacementStats] = useState<{ semesterId: number; stats: DashboardPlacementSummary['stats']; companies: DashboardPlacementSummary['companies'] } | null>(null);
  const [internshipStats, setInternshipStats] = useState<{ semesterId: number; data: QhdnDashboardSummary } | null>(null);
  const [internshipError, setInternshipError] = useState('');
  const [eligibleError, setEligibleError] = useState('');
  const [eligibleLoading, setEligibleLoading] = useState(false);
  const dashboardRequest = useRef<AbortController | null>(null);

  const quotas = internshipStats?.semesterId === selectedSemesterId ? internshipStats.data.quotas : undefined;
  const hasRecruitmentRounds = internshipStats?.semesterId === selectedSemesterId ? internshipStats.data.hasRecruitmentRounds : undefined;
  const periodNotice = !catalog.loading && !catalog.error && (
    !catalog.selectedPeriod ? 'Chưa có học kỳ phù hợp.' :
    !selectedSemesterId ? 'Học kỳ này chưa liên kết với kỳ OJT.' : hasRecruitmentRounds === false ? missingRecruitmentRounds : ''
  );
  const isLoading = !!selectedSemesterId && !quotas && !internshipError;

  // Coordinations data for rejected & accepted widgets
  const { ref: coordinationSection, reached: loadCoordinations } = useNearViewport<HTMLDivElement>();
  const [coordinationsLoading, setCoordinationsLoading] = useState(true);
  const [coordinationsError, setCoordinationsError] = useState('');
  const [rejectedCoordinations, setRejectedCoordinations] = useState<
    CoordinationItem[]
  >([]);
  const [acceptedCoordinations, setAcceptedCoordinations] = useState<
    CoordinationItem[]
  >([]);

  // Quota view mode: Chart (Top 8) vs Table (Toàn bộ DN)
  const [quotaViewMode, setQuotaViewMode] = useState<"chart" | "list">("chart");
  const [quotaSearch, setQuotaSearch] = useState("");

  const pipelineSectionRef = useRef<HTMLDivElement | null>(null);
  const quotaSectionRef = useRef<HTMLDivElement | null>(null);
  const [visibleCharts, setVisibleCharts] = useState({ pipeline: false, quota: false });
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(media.matches);
    media.addEventListener('change', update);
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        const key = entry.target === pipelineSectionRef.current ? 'pipeline' : 'quota';
        setVisibleCharts(previous => ({ ...previous, [key]: true }));
        observer.unobserve(entry.target);
      }
    }, { threshold: .12 });
    for (const section of [pipelineSectionRef.current, quotaSectionRef.current]) if (section) observer.observe(section);
    return () => { observer.disconnect(); media.removeEventListener('change', update); };
  }, []);

  // Count exactly the same students and current decisions as the coordination screen.
  useEffect(() => {
    setPlacementStats(null);
    setInternshipStats(null);
    setEligibleError('');
    setInternshipError('');
    setEligibleLoading(!!selectedSemesterId);
    if (!selectedSemesterId) return;
    const controller = new AbortController();
    const { signal } = controller;
    dashboardRequest.current = controller;
    queueMicrotask(() => {
      if (signal.aborted) return;
      void Promise.allSettled([
        getDashboardPlacementSummary(selectedSemesterId, signal)
          .then(summary => { if (!signal.aborted) setPlacementStats({ semesterId: selectedSemesterId, ...summary }); })
          .catch(error => { if (!signal.aborted) setEligibleError(errorMessage(error)); }),
        getQhdnDashboardSummary(selectedSemesterId, signal)
          .then(data => { if (!signal.aborted) setInternshipStats({ semesterId: selectedSemesterId, data }); })
          .catch(error => { if (!signal.aborted) setInternshipError(errorMessage(error)); }),
      ]).finally(() => {
        if (dashboardRequest.current === controller) dashboardRequest.current = null;
        if (!signal.aborted) setEligibleLoading(false);
      });
    });
    return () => {
      controller.abort();
      if (dashboardRequest.current === controller) dashboardRequest.current = null;
    };
  }, [selectedSemesterId,cacheRevision]);

  useEffect(() => {
    setRejectedCoordinations([]);
    setAcceptedCoordinations([]);
    setCoordinationsError('');
    setCoordinationsLoading(!!selectedSemesterId);
    if (!selectedSemesterId || !loadCoordinations) return;

    const controller = new AbortController();
    loadAllPages(page => listCoordinations(
      { page, limit: 100, ojtSemesterId: selectedSemesterId }, controller.signal,
    ).then(r => r.data), controller.signal).then(items => {
      if (controller.signal.aborted) return;
      const latest = new Map<number, CoordinationItem>();
      for (const item of items) {
        const previous = latest.get(item.registrationId);
        if (!previous || previous.id < item.id) latest.set(item.registrationId, item);
      }
      const current = Array.from(latest.values());
      setRejectedCoordinations(current.filter(item => item.decision === 'REJECTED'));
      setAcceptedCoordinations(current.filter(item => item.decision === 'ACCEPTED'));
    }).catch(error => {
      if (!controller.signal.aborted) setCoordinationsError(errorMessage(error));
    }).finally(() => {
      if (!controller.signal.aborted) setCoordinationsLoading(false);
    });
    return () => controller.abort();
  }, [selectedSemesterId, loadCoordinations,cacheRevision]);

  // Tính toán Quota của từng doanh nghiệp từ vị trí tuyển dụng
  const enterpriseQuotaList = useMemo(() => {
    if (!selectedSemesterId || !quotas) return [];
    const byCompany = new Map(quotas.map(row => [row.companyId, row]));
    const confirmed = new Map(placementStats?.semesterId === selectedSemesterId
      ? placementStats.companies.map(row => [row.id, row]) : []);
    const ids = new Set([...byCompany.keys(), ...confirmed.keys()]);
    return Array.from(ids, id => {
        const quota = byCompany.get(id);
        const received = confirmed.get(id);
        const company = (quota ?? received)!;
        const totalQuota = quota?.capacity ?? 0;
        const remainingSlots = quota?.remainingSlots ?? 0;
        const acceptedCount = received?.actualCount ?? Math.max(0, totalQuota - remainingSlots);

        return {
          id,
          name: company.name,
          code: company.code,
          industry: company.industry || "Chưa cập nhật",
          totalQuota,
          acceptedCount,
          availableQuota: Math.max(0,totalQuota-acceptedCount),
        };
      })
      .sort((a, b) => b.totalQuota - a.totalQuota);
  }, [quotas, selectedSemesterId, placementStats]);

  // Top 8 DN có chỉ tiêu lớn nhất
  const top8Partners = useMemo(() => {
    return enterpriseQuotaList.slice(0, 8);
  }, [enterpriseQuotaList]);

  // Bảng xếp hạng đối tác tìm kiếm
  const fullRankingPartners = useMemo(() => {
    const q = quotaSearch.trim().toLowerCase();
    if (!q) return enterpriseQuotaList;
    return enterpriseQuotaList.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.industry.toLowerCase().includes(q),
    );
  }, [enterpriseQuotaList, quotaSearch]);

  // Keep a failed request distinct from a successful count of zero.
  const kpiStats = useMemo<Record<
    "handedOff" | "assigned" | "rejected" | "waiting" | "partnerCount" |
    "acceptanceRate" | "inProgress" | "completed", number | null>>(() => {
    const roster = placementStats?.semesterId === selectedSemesterId ? placementStats.stats : null;
    const summary = internshipStats?.semesterId === selectedSemesterId ? internshipStats.data : null;
    return {
      handedOff: roster?.handedOff ?? null,
      assigned: roster?.assigned ?? null,
      rejected: roster?.rejected ?? null,
      waiting: roster?.waiting ?? null,
      partnerCount: roster && summary ? enterpriseQuotaList.length : null,
      acceptanceRate: roster?.acceptanceRate ?? null,
      inProgress: summary?.progress?.inProgress ?? null,
      completed: summary?.progress?.completed ?? null,
    };
  }, [placementStats, internshipStats, enterpriseQuotaList, selectedSemesterId]);

  const metrics = [
    {
      id: 'handed-off',
      label: <button type="button" className="qhdn-overview-metric-link"
        onClick={() => navigate('/qhdn/coordination' + (selectedSemesterId ? '?semester=' + selectedSemesterId : ''))}>Sinh viên đủ điều kiện</button>,
      value: kpiStats.handedOff ?? "—",
      detail: selectedSemesterName,
    },
    {
      id: 'acceptance-rate',
      label: "Tỷ lệ tiếp nhận thực tập",
      value: kpiStats.acceptanceRate == null ? "—" : `${kpiStats.acceptanceRate}%`,
      detail: `Được tiếp nhận: ${kpiStats.assigned ?? "—"} / ${kpiStats.handedOff ?? "—"} sinh viên`,
    },
    {
      id: 'completed',
      label: <button type="button" className="qhdn-overview-metric-link" onClick={() => navigate("/qhdn/evaluations")}>Đã hoàn thành thực tập</button>,
      value: kpiStats.completed ?? "—",
      detail: `Đang thực tập: ${kpiStats.inProgress ?? "—"} sinh viên`,
    },
    {
      id: 'partners',
      label: <button type="button" className="qhdn-overview-metric-link" onClick={() => navigate("/qhdn/enterprises")}>Doanh nghiệp liên kết</button>,
      value: kpiStats.partnerCount ?? "—",
      detail: `Tổng chỉ tiêu: ${quotas ? quotas.reduce((total, row) => total + row.capacity, 0) : "—"} chỗ`,
    },
    {
      id: 'rejected',
      label: <button type="button" className="qhdn-overview-metric-link" onClick={() => navigate("/qhdn/coordination")}>Bị doanh nghiệp từ chối</button>,
      value: kpiStats.rejected ?? "—",
      detail: `Chờ doanh nghiệp duyệt: ${kpiStats.waiting ?? "—"} sinh viên`,
      attention: true,
    },
  ];

  const dashboardLoading = catalog.loading || isLoading || eligibleLoading;

  return (
    <div className="qhdn-overview space-y-6 pb-12">
      <QhdnPageHeader title="Tổng quan Quan hệ Doanh nghiệp"
        description="Điều phối sinh viên, theo dõi chỉ tiêu và kết quả OJT." />

      <section aria-label="Chỉ số OJT" aria-busy={dashboardLoading}>
        <dl className="qhdn-overview-metrics">
          {metrics.map(metric => <div key={metric.id} className="ojt-dashboard-panel qhdn-overview-metric" data-attention={metric.attention}>
            <dt>{metric.label}</dt>
            <dd>
              <p className="qhdn-overview-value">{metric.value}</p>
              <p className="mt-1 text-xs leading-5 text-[var(--ojt-muted)]">{metric.detail}</p>
            </dd>
          </div>)}
        </dl>
      </section>

      <section aria-labelledby="qhdn-period-heading" className="ojt-dashboard-panel qhdn-overview-toolbar">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[var(--ojt-menu-accent-bg)] text-[var(--ojt-menu-accent-ink)]">
            <CalendarDays size={18} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 id="qhdn-period-heading" className="text-sm font-semibold">Học kỳ theo dõi</h2>
            {dashboardLoading ? (
              <p role="status" className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--ojt-muted)]">
                <RefreshCw size={14} aria-hidden="true" className="shrink-0 motion-safe:animate-spin" />Đang cập nhật dữ liệu…
              </p>
            ) : <p className="mt-0.5 text-xs text-[var(--ojt-muted)]">Bộ lọc áp dụng cho cả 5 thẻ số liệu và các biểu đồ.</p>}
          </div>
        </div>
        <div className="grid w-full min-w-0 gap-2 min-[360px]:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] md:max-w-[32rem]">
          <AcademicPeriodFilter selection={catalog} layout="grid" controlClassName="qhdn-overview-control" />
        </div>
      </section>

      {periodNotice && <p role="status" className="qhdn-overview-notice">{periodNotice}</p>}
      {catalog.error && <Notice>{catalog.error}</Notice>}
      {eligibleError && <Notice>Không tải được số sinh viên đủ điều kiện: {eligibleError}.</Notice>}
      {internshipError && <Notice>Không tải được số sinh viên đang thực tập và đã hoàn thành: {internshipError}.</Notice>}

      <section aria-labelledby="qhdn-charts-heading" className="ojt-dashboard-charts">
        <h2 id="qhdn-charts-heading" className="qhdn-overview-section-title">Biểu đồ và chỉ tiêu</h2>
        <div className="qhdn-overview-columns">
          <div ref={pipelineSectionRef} data-visible={visibleCharts.pipeline} data-motion={reducedMotion?'reduced':'animated'} className="ojt-dashboard-panel">
            <header className="ojt-dashboard-heading">
              <div className="min-w-0">
                <h3 className="font-semibold">Tiến độ toàn trình OJT</h3>
                <p className="mt-1 break-words text-sm text-[var(--ojt-muted)]">{selectedSemesterName}</p>
              </div>
            </header>
            <div className="qhdn-overview-chart">
              {!visibleCharts.pipeline || eligibleLoading
                ? <p role="status" className="qhdn-overview-chart-message">Đang tải tiến độ OJT…</p>
                : <OjtPipelineChart stats={kpiStats} reducedMotion={reducedMotion} />}
            </div>
          </div>

          <div ref={quotaSectionRef} data-visible={visibleCharts.quota} data-motion={reducedMotion?'reduced':'animated'} className="ojt-dashboard-panel">
            <header className="ojt-dashboard-heading">
              <div className="min-w-0">
                <h3 className="font-semibold">Chỉ tiêu doanh nghiệp</h3>
                <p className="mt-1 text-sm text-[var(--ojt-muted)]">
                  {quotaViewMode === 'chart' && top8Partners.length > 0
                    ? `${top8Partners.length} / ${enterpriseQuotaList.length} doanh nghiệp có tổng chỉ tiêu cao nhất`
                    : `${enterpriseQuotaList.length} doanh nghiệp trong kỳ`}
                </p>
              </div>
              <div className="qhdn-overview-toggle" role="group" aria-label="Cách xem chỉ tiêu">
                <button type="button" onClick={() => setQuotaViewMode("chart")} aria-pressed={quotaViewMode === "chart"} title="Xem dạng biểu đồ Top 8">
                  <ChartArea size={15} aria-hidden="true" />Top 8
                </button>
                <button type="button" onClick={() => setQuotaViewMode("list")} aria-pressed={quotaViewMode === "list"} title="Xem toàn bộ danh sách đối tác">
                  <List size={15} aria-hidden="true" />Toàn bộ
                </button>
              </div>
            </header>

            {quotaViewMode === "chart" && (
              <div className="qhdn-overview-chart">
                {visibleCharts.quota && !isLoading && !eligibleLoading
                  ? <EnterpriseQuotaChart partners={top8Partners} reducedMotion={reducedMotion} />
                  : <p role="status" className="qhdn-overview-chart-message">Đang tải chỉ tiêu doanh nghiệp…</p>}
              </div>
            )}

            {quotaViewMode === "list" && (
              <div className="qhdn-overview-ranking">
                <div className="relative">
                  <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ojt-muted)]" />
                  <input type="text" aria-label="Tìm doanh nghiệp theo tên, mã hoặc ngành"
                    placeholder="Tìm doanh nghiệp…" value={quotaSearch}
                    onChange={(e) => setQuotaSearch(e.target.value)} className="qhdn-overview-control qhdn-overview-search" />
                </div>
                <div className="qhdn-overview-ranking-header"><span>Doanh nghiệp</span><span>Đã nhận / chỉ tiêu</span></div>
                <div className="min-h-0 flex-1 overflow-y-auto">
                  {fullRankingPartners.length === 0 ? (
                    <p className="qhdn-overview-chart-message">
                      {dashboardLoading ? 'Đang tải chỉ tiêu doanh nghiệp…' : enterpriseQuotaList.length ? 'Không tìm thấy doanh nghiệp phù hợp.' : 'Chưa có dữ liệu chỉ tiêu doanh nghiệp cho kỳ này.'}
                    </p>
                  ) : (
                    <ol className="divide-y divide-[var(--ojt-line)]">
                      {fullRankingPartners.map((ent, idx) => {
                        const fill = ent.totalQuota > 0 ? Math.round((ent.acceptedCount / ent.totalQuota) * 100) : 0;
                        return (
                          <li key={ent.id} className="qhdn-overview-ranking-row">
                            <div className="min-w-0">
                              <p className="break-words text-sm font-semibold">{idx + 1}. {ent.name}</p>
                              <p className="mt-0.5 break-words text-xs text-[var(--ojt-muted)]">{ent.code}, {ent.industry}</p>
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap justify-between gap-x-2 text-xs font-semibold tabular-nums">
                                <span>{ent.acceptedCount} / {ent.totalQuota}</span><span>{fill}%</span>
                              </div>
                              <div className="qhdn-overview-track" aria-hidden="true">
                                <div style={{ width: `${Math.min(100,fill)}%` }} />
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <section aria-labelledby="qhdn-responses-heading">
        <h2 id="qhdn-responses-heading" className="qhdn-overview-section-title">Phản hồi từ doanh nghiệp</h2>
        <div ref={coordinationSection} className="qhdn-overview-columns" aria-busy={coordinationsLoading}>
          {coordinationsError && <p role="alert" className="qhdn-overview-notice col-span-full">{coordinationsError}</p>}
          <article className="ojt-dashboard-panel qhdn-overview-rejected">
            <header className="ojt-dashboard-heading qhdn-overview-response-heading">
              <div className="min-w-0">
                <h3 className="font-semibold">Hồ sơ bị từ chối</h3>
                <p className="mt-1 text-sm text-[var(--ojt-muted)]">Sinh viên có thể ứng tuyển lại vào vị trí khác.</p>
              </div>
              <button type="button" onClick={() => navigate("/qhdn/coordination")} className="ojt-dashboard-link">Theo dõi hồ sơ</button>
            </header>
            {rejectedCoordinations.length === 0 ? (
              <p className="ojt-dashboard-message">
                {coordinationsLoading ? 'Đang tải hồ sơ…' : coordinationsError ? 'Không tải được hồ sơ.' : 'Hiện không có hồ sơ nào bị doanh nghiệp từ chối.'}
              </p>
            ) : (
              <ul className="divide-y divide-[var(--qhdn-rejection-border)]">
                {rejectedCoordinations.slice(0, 4).map(coor => (
                  <li key={coor.id} className="ojt-dashboard-row">
                    <div className="min-w-0 flex-[1_1_12rem] [overflow-wrap:anywhere]">
                      <p className="font-semibold">{coor.student?.fullName || "Sinh viên"}</p>
                      {coor.student?.studentCode && <p className="text-xs text-[var(--ojt-muted)]">{coor.student.studentCode}</p>}
                      <p className="mt-1 text-xs text-[var(--ojt-muted)]">{coor.company?.name || "Doanh nghiệp"}</p>
                      <p className="mt-1 text-xs text-[var(--ojt-danger)]">Lý do: {coor.rejectReason || "Chưa đạt yêu cầu phỏng vấn"}</p>
                    </div>
                    <button type="button" onClick={() => navigate("/qhdn/coordination")} className="ojt-dashboard-link">Xem trạng thái</button>
                  </li>
                ))}
              </ul>
            )}
          </article>

          <article className="ojt-dashboard-panel qhdn-overview-accepted-panel">
            <header className="ojt-dashboard-heading qhdn-overview-response-heading">
              <div className="min-w-0">
                <h3 className="font-semibold">Phản hồi tiếp nhận mới nhất</h3>
                <p className="mt-1 text-sm text-[var(--ojt-muted)]">Sinh viên được đối tác chấp thuận thực tập.</p>
              </div>
              <button type="button" onClick={() => navigate("/qhdn/enterprises")} className="ojt-dashboard-link">Xem đối tác</button>
            </header>
            {acceptedCoordinations.length === 0 ? (
              <p className="ojt-dashboard-message">
                {coordinationsLoading ? 'Đang tải hồ sơ…' : coordinationsError ? 'Không tải được hồ sơ.' : 'Chưa có phản hồi tiếp nhận mới từ doanh nghiệp trong kỳ này.'}
              </p>
            ) : (
              <ul className="divide-y divide-[var(--qhdn-success-border)]">
                {acceptedCoordinations.slice(0, 4).map(coor => (
                  <li key={coor.id} className="ojt-dashboard-row">
                    <div className="min-w-0 flex-[1_1_12rem] [overflow-wrap:anywhere]">
                      <p className="font-semibold">{coor.student?.fullName || "Sinh viên"}</p>
                      <p className="mt-1 text-xs text-[var(--ojt-muted)]">{coor.company?.name || "Doanh nghiệp"}</p>
                      <p className="mt-0.5 text-xs text-[var(--ojt-muted)]">Vị trí: {coor.position?.title || "Thực tập sinh"}</p>
                    </div>
                    <span className="qhdn-overview-accepted">Đã chấp thuận</span>
                  </li>
                ))}
              </ul>
            )}
          </article>
        </div>
      </section>
    </div>
  );
};

export default QhdnDashboard;
