import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  BriefcaseBusiness,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  UserRoundPlus,
  Users,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { useReducedMotion } from '@/hooks/shared/useReducedMotion';
import { displayTaskTime } from '@/utils/shared/taskTime';
import {
  enterpriseService,
  type DashboardCandidate,
  type DashboardTaskSummary,
  type RecruitmentPost,
} from '@/services/enterpriseService';
import { describeApiError } from '@/services/apiService';
import { loadRecruitmentOverview, recruitmentTotals } from '@/utils/enterprise/recruitment';
import { RecruitmentSlotsChart } from '@/components/enterprise/RecruitmentSlotsChart';
import { EnterpriseTaskProgress } from '@/components/enterprise/EnterpriseTaskProgress';
import { Link } from 'react-router-dom';
import { useEnterprise } from '@/contexts/EnterpriseContext';
import { useEnterpriseCacheRefresh } from '@/hooks/enterprise/useEnterpriseCacheRefresh';

interface EnterpriseDashboardStats {
  totalRecruitmentPosts: number;
  publishedRecruitmentPosts: number;
  remainingPositions: number;
  pendingCandidates: number;
  acceptedInterns: number;
  rejectedCandidates: number;
  activeInterns: number;
  completedInterns: number;
}

const emptyDashboardStats: EnterpriseDashboardStats = {
  totalRecruitmentPosts: 0,
  publishedRecruitmentPosts: 0,
  remainingPositions: 0,
  pendingCandidates: 0,
  acceptedInterns: 0,
  rejectedCandidates: 0,
  activeInterns: 0,
  completedInterns: 0,
};

interface CandidateStage {
  label: string;
  value: number;
}


const statsCachePrefixes = ['/enterprise/dashboard/candidates:', '/enterprise/recruitment/posts:'];
const taskCachePrefixes = ['/enterprise/dashboard/tasks:'];

// Trang Tổng quan tổng hợp vị trí tuyển dụng, hồ sơ ứng viên và tiến độ nhiệm vụ.
export const EnterpriseDashboard: React.FC = () => {
  // Hồ sơ cung cấp mã doanh nghiệp và các số tổng hợp dùng trên Dashboard.
  const { profile, companyId, loading, error: profileError } = useEnterprise();
  const summary = profile?.summary;
  const [taskSummary, setTaskSummary] = useState<DashboardTaskSummary>({
    total: 0, completed: 0, inProgress: 0, todo: 0, overdue: 0, dueSoon: 0, attention: [],
  });
  const [tasksLoading, setTasksLoading] = useState(true);
  const [tasksError, setTasksError] = useState<string | null>(null);
  const [candidateTooltipPortal, setCandidateTooltipPortal] = useState<HTMLDivElement | null>(null);
  const [dashboardStats, setDashboardStats] = useState(emptyDashboardStats);
  const [recruitmentPosts, setRecruitmentPosts] = useState<RecruitmentPost[]>([]);
  const [pendingCandidates, setPendingCandidates] = useState<DashboardCandidate[]>([]);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);
  const reducedMotion = useReducedMotion();
  const candidateGradientId = `candidate-gradient-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [statsRevision, setStatsRevision] = useState(0);
  const [taskRevision, setTaskRevision] = useState(0);
  // Cập nhật tiến độ không cần tải lại thống kê ứng viên và tin tuyển dụng.
  useEnterpriseCacheRefresh(statsCachePrefixes, () => setStatsRevision(value => value + 1));
  useEnterpriseCacheRefresh(taskCachePrefixes, () => setTaskRevision(value => value + 1));

  // Tải đồng thời số liệu tuyển dụng và ứng viên để dựng các thẻ thống kê và biểu đồ.
  useEffect(() => {
    if (loading) return;
    if (profileError || !companyId) {
      setStatsError(profileError || 'Không tìm thấy doanh nghiệp để tải thống kê.');
      setStatsLoading(false);
      return;
    }

    const controller = new AbortController();
    const loadDashboardStats = async () => {
      setStatsLoading(true);
      setStatsError(null);
      try {
        if (!summary) throw new Error('Không thể tải thống kê doanh nghiệp.');
        const [recruitment, candidates] = await Promise.all([
          loadRecruitmentOverview(summary.publishedPosts, controller.signal),
          enterpriseService.dashboardCandidates(controller.signal),
        ]);
        if (controller.signal.aborted) return;

        const { publishedPosts } = recruitment;
        const currentSummary = summary;
        const counts = [
          currentSummary.pendingCandidates,
          currentSummary.acceptedInterns,
          currentSummary.completedInterns,
          currentSummary.activeInterns,
          currentSummary.pendingPosts,
          currentSummary.publishedPosts,
          candidates.rejectedCount,
        ];
        if (!counts.every(count => Number.isSafeInteger(count) && count >= 0)) {
          throw new Error('Chưa tải được đầy đủ số liệu thống kê. Vui lòng thử lại.');
        }
        setRecruitmentPosts(publishedPosts);
        setPendingCandidates(candidates.items);
        setDashboardStats({
          totalRecruitmentPosts: recruitment.total,
          publishedRecruitmentPosts: publishedPosts.length,
          remainingPositions: recruitmentTotals(publishedPosts).remaining,
          pendingCandidates: currentSummary.pendingCandidates,
          acceptedInterns: currentSummary.acceptedInterns,
          rejectedCandidates: candidates.rejectedCount,
          activeInterns: currentSummary.activeInterns,
          completedInterns: currentSummary.completedInterns,
        });
      } catch (err: unknown) {
        if (controller.signal.aborted) return;
        const message = describeApiError(err, 'Không thể tải thống kê dashboard');
        setStatsError(message);
      } finally {
        if (!controller.signal.aborted) setStatsLoading(false);
      }
    };

    queueMicrotask(() => { if (!controller.signal.aborted) void loadDashboardStats(); });
    return () => controller.abort();
  }, [companyId, loading, profileError, summary, statsRevision]);

  // Khối tiến độ nhiệm vụ có yêu cầu tải và trạng thái lỗi riêng.
  useEffect(() => {
    if (!companyId) return;
    const controller = new AbortController();
    const loadTaskProgress = async () => {
      setTasksLoading(true);
      setTasksError(null);
      try {
        const data = await enterpriseService.dashboardTasks(controller.signal);
        if (!controller.signal.aborted) setTaskSummary(data);
      } catch (err: unknown) {
        if (controller.signal.aborted) return;
        const message = describeApiError(err, 'Không thể tải dữ liệu tiến độ task');
        setTasksError(message);
      } finally {
        if (!controller.signal.aborted) setTasksLoading(false);
      }
    };

    void loadTaskProgress();
    return () => controller.abort();
  }, [companyId, taskRevision]);

  const companyName = profile?.name || 'Doanh nghiệp Đối tác';
  const candidateStages = useMemo<CandidateStage[]>(() => [
    { label: 'Chờ duyệt', value: dashboardStats.pendingCandidates },
    {
      label: 'Đang theo dõi',
      value: dashboardStats.activeInterns,
    },
    { label: 'Đã có điểm OJT', value: dashboardStats.completedInterns },
    { label: 'Đã từ chối', value: dashboardStats.rejectedCandidates },
  ], [dashboardStats]);
  const candidateChartLabel = useMemo(
    () => candidateStages.map(stage => `${stage.label}: ${stage.value}`).join(', '),
    [candidateStages],
  );
  const statCards = [
    { label: 'Hồ sơ chờ duyệt', value: profileError ? undefined : summary?.pendingCandidates,
      detail: 'Hồ sơ đang chờ phản hồi', icon: Users, to: '/enterprise/candidates' },
    { label: 'Đang theo dõi', statKey: 'Đã tiếp nhận', value: profileError ? undefined : summary?.activeInterns,
      detail: 'Đã chấp nhận hoặc phân công, chưa có điểm', icon: ClipboardList, to: '/enterprise/interns' },
    { label: 'Đã có điểm OJT', statKey: 'Đã hoàn thành', value: profileError ? undefined : summary?.completedInterns,
      detail: 'Có điểm đánh giá đã nộp', icon: CheckCircle2, to: '/enterprise/interns' },
    { label: 'Tin tuyển dụng', value: statsLoading || statsError ? undefined : dashboardStats.totalRecruitmentPosts,
      detail: statsLoading || statsError ? '—' : `${dashboardStats.publishedRecruitmentPosts} tin đang hiển thị`, icon: BriefcaseBusiness, to: '/enterprise/jobs' },
    { label: 'Chỗ còn tuyển', statKey: 'Vị trí còn trống', value: statsLoading || statsError ? undefined : dashboardStats.remainingPositions,
      detail: 'Trong các tin đang tuyển', icon: UserRoundPlus, to: '/enterprise/jobs' },
  ];

  return (
    <div className="enterprise-dashboard min-w-0 space-y-6 pb-4 tabular-nums sm:space-y-7">
      <header className="rounded-2xl bg-[var(--ojt-banner)] px-5 py-6 text-[var(--ojt-surface)] [background-image:var(--ojt-banner-wash)] sm:px-8 sm:py-8">
        <h1 className="text-balance break-words text-[1.75rem] font-semibold leading-tight tracking-tight sm:text-4xl">
          Tổng quan doanh nghiệp
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="min-w-0 break-words text-sm font-medium text-[var(--ojt-banner-text)] sm:text-base">{companyName}</p>
          <span className="rounded-full border border-[var(--ojt-banner-badge-line)] bg-[var(--ojt-banner-badge)] px-2.5 py-1 text-xs text-[var(--ojt-banner-text)]">
            {profile?.status === 'ACTIVE' ? 'Đối tác chính thức' : 'Doanh nghiệp đối tác'}
          </span>
        </div>
      </header>

      <section aria-labelledby="enterprise-stat-heading">
        <h2 id="enterprise-stat-heading" className="mb-3 text-lg font-semibold tracking-tight">Chỉ số OJT</h2>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {statCards.map(({ icon: Icon, ...stat }) => (
            <div key={stat.statKey ?? stat.label} className="relative min-w-0 rounded-xl border border-[var(--ojt-line)] bg-[var(--ojt-surface)] p-3 last:col-span-2 hover:border-[var(--ojt-focus)] sm:p-4 xl:last:col-span-1">
              <dt className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <Link
                  to={stat.to}
                  data-stat-label={stat.statKey ?? stat.label}
                  aria-label={stat.value === undefined ? stat.label : `${stat.label}: ${stat.value}`}
                  className="flex min-h-10 flex-1 items-center text-xs font-semibold leading-4 text-[var(--ojt-muted)] after:absolute after:inset-0 after:rounded-xl sm:text-sm"
                >
                  {stat.label}
                </Link>
                <span className="hidden size-8 shrink-0 place-items-center rounded-lg bg-[var(--ojt-menu-accent-bg)] text-[var(--ojt-menu-accent-ink)] min-[390px]:grid">
                  <Icon aria-hidden="true" size={16} />
                </span>
              </dt>
              <dd>
                <p className="text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">{stat.value ?? '—'}</p>
                <p className="mt-1.5 break-words text-xs leading-5 text-[var(--ojt-muted)]">{stat.detail}</p>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="enterprise-charts-heading" className="ojt-dashboard-charts">
        <h2 id="enterprise-charts-heading" className="mb-3 text-lg font-semibold tracking-tight">Biểu đồ và tiến độ</h2>
        <div className="grid gap-3 lg:grid-cols-2 min-[1440px]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <article className="ojt-dashboard-panel lg:col-span-2 min-[1440px]:col-span-1">
            <header className="ojt-dashboard-heading">
              <div className="min-w-0">
                <h3 className="text-base font-semibold">Trạng thái ứng viên và thực tập</h3>
                <p className="mt-1 text-xs text-[var(--ojt-muted)]">Số lượng theo từng nhóm hồ sơ và tiến độ OJT.</p>
              </div>
              <Link to="/enterprise/candidates" className="ojt-dashboard-link">Quản lý hồ sơ</Link>
            </header>
            {statsLoading ? <p role="status" className="ojt-dashboard-message">Đang tải trạng thái sinh viên…</p>
              : statsError ? <p role="alert" className="ojt-dashboard-message text-[var(--ojt-danger)]">{statsError}</p>
              : (
                <div className="p-4 sm:p-5">
                  <div role="img" aria-label={`Biểu đồ trạng thái sinh viên: ${candidateChartLabel}`} className="h-56">
                    <ChartContainer config={{ value: { label: 'Sinh viên', color: 'var(--ojt-chart-strong)' } }} className="h-full w-full aspect-auto">
                      <BarChart accessibilityLayer layout="vertical" data={candidateStages} margin={{ top: 4, right: 36, left: 0, bottom: 4 }}>
                        <defs>
                          <linearGradient id={candidateGradientId} x1="0" y1="0" x2="1" y2="0">
                            <stop offset="0%" stopColor="var(--ojt-chart-strong)" />
                            <stop offset="100%" stopColor="var(--ojt-chart-mid)" />
                          </linearGradient>
                        </defs>
                        <CartesianGrid horizontal={false} stroke="var(--ojt-line)" />
                        <XAxis type="number" axisLine={false} tickLine={false} allowDecimals={false} />
                        <YAxis type="category" dataKey="label" width={108} axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: 'var(--ojt-muted)' }} />
                        <ChartTooltip cursor={false} portal={candidateTooltipPortal} wrapperStyle={{ pointerEvents: 'none' }}
                          content={<ChartTooltipContent className="ojt-dashboard-chart-tooltip" color="var(--ojt-chart-strong)" />} />
                        <Bar dataKey="value" fill={`url(#${candidateGradientId})`} radius={[0, 4, 4, 0]} maxBarSize={20} isAnimationActive={!reducedMotion}>
                          <LabelList dataKey="value" position="right" className="fill-[var(--ojt-ink)] text-xs font-semibold" />
                        </Bar>
                      </BarChart>
                    </ChartContainer>
                  </div>
                  <div ref={setCandidateTooltipPortal} data-chart-details="candidates" className="ojt-dashboard-chart-details" />
                </div>
              )}
          </article>
          <RecruitmentSlotsChart posts={recruitmentPosts} loading={statsLoading} error={statsError} />
          <EnterpriseTaskProgress summary={taskSummary} loading={tasksLoading} error={tasksError} />
        </div>
      </section>

      <section aria-labelledby="enterprise-work-heading">
        <h2 id="enterprise-work-heading" className="mb-4 text-xl font-semibold tracking-tight">Việc cần xử lý</h2>
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <article aria-labelledby="enterprise-candidates-heading" className="ojt-dashboard-panel">
            <header className="ojt-dashboard-heading gap-y-3 bg-blue-50">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[var(--ojt-surface)] text-[var(--ojt-accent)]">
                  <Users aria-hidden="true" size={19} />
                </span>
                <div className="min-w-0">
                  <h3 id="enterprise-candidates-heading" className="text-base font-semibold">Hồ sơ chờ duyệt</h3>
                  {!statsLoading && !statsError && (
                    <p className="mt-0.5 text-sm text-[var(--ojt-accent)]">
                      <strong>{dashboardStats.pendingCandidates}</strong> hồ sơ đang chờ
                    </p>
                  )}
                </div>
              </div>
              <Link to="/enterprise/candidates" className="inline-flex min-h-11 items-center rounded-lg bg-[var(--ojt-accent)] px-3 text-sm font-semibold text-[var(--ojt-surface)] hover:bg-blue-900">
                Duyệt hồ sơ
              </Link>
            </header>
            {statsLoading ? (
              <p role="status" className="ojt-dashboard-message">Đang tải hồ sơ chờ duyệt…</p>
            ) : statsError ? (
              <p role="alert" className="ojt-dashboard-message text-[var(--ojt-danger)]">Không tải được danh sách hồ sơ chờ duyệt.</p>
            ) : pendingCandidates.length ? (
              <ul className="divide-y divide-[var(--ojt-line)]">
                {pendingCandidates.map(candidate => (
                  <li key={candidate.id}>
                    <Link to="/enterprise/candidates" className="ojt-dashboard-row hover:bg-[var(--ojt-paper)]">
                      <div className="min-w-0 flex-[1_1_10rem]">
                        <p className="break-words font-semibold">{candidate.fullName}</p>
                        <p className="mt-0.5 flex flex-wrap gap-x-3 break-words text-xs text-[var(--ojt-muted)]">
                          <span>{candidate.studentCode}</span>
                          {candidate.positionTitle && <span>{candidate.positionTitle}</span>}
                        </p>
                      </div>
                      <span className="text-xs text-[var(--ojt-muted)]">
                        {candidate.introducedAt
                          ? new Date(candidate.introducedAt).toLocaleString('vi-VN', {
                              day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
                            })
                          : 'Mới'}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="ojt-dashboard-message">Chưa có hồ sơ nào đang chờ duyệt.</p>}
          </article>

          <article aria-labelledby="enterprise-deadlines-heading" className="ojt-dashboard-panel">
            <header className="ojt-dashboard-heading gap-y-3 bg-blue-50">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[var(--ojt-surface)] text-[var(--ojt-accent)]">
                  <CalendarClock aria-hidden="true" size={19} />
                </span>
                <h3 id="enterprise-deadlines-heading" className="text-base font-semibold">Nhiệm vụ đến hạn</h3>
              </div>
              <Link to="/enterprise/interns" className="ojt-dashboard-link">Xem nhiệm vụ</Link>
            </header>
            {tasksLoading ? (
              <p role="status" className="ojt-dashboard-message">Đang tải nhiệm vụ…</p>
            ) : tasksError ? (
              <p role="alert" className="ojt-dashboard-message text-[var(--ojt-danger)]">{tasksError}</p>
            ) : (
              <>
                <div className="flex flex-wrap gap-2 px-4 py-3 text-sm sm:px-5">
                  <span className={`rounded-md px-2.5 py-1 ${taskSummary.overdue > 0 ? 'bg-[var(--ojt-accent)] text-[var(--ojt-surface)]' : 'bg-[var(--ojt-paper)] text-[var(--ojt-muted)]'}`}>
                    <strong>{taskSummary.overdue}</strong> quá hạn
                  </span>
                  <span className="rounded-md bg-[var(--ojt-paper)] px-2.5 py-1 text-[var(--ojt-muted)]">
                    <strong>{taskSummary.dueSoon}</strong> sắp đến hạn
                  </span>
                </div>
                {taskSummary.attention.length ? (
                  <ul className="divide-y divide-[var(--ojt-line)] border-t border-[var(--ojt-line)]">
                    {taskSummary.attention.map(task => (
                      <li key={task.id} className="ojt-dashboard-row gap-y-2">
                        <div className="min-w-0 flex-[1_1_10rem]">
                          <p className="break-words font-medium">{task.name}</p>
                          <p className="mt-0.5 break-words text-xs text-[var(--ojt-muted)]">{task.fullName || 'Sinh viên'}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ojt-muted)]">
                          <span className={`rounded-md px-2 py-1 font-medium ${task.enterpriseStatus === 'OVERDUE' ? 'bg-blue-100 text-blue-900' : 'bg-[var(--ojt-paper)]'}`}>
                            {task.enterpriseStatus === 'OVERDUE' ? 'Quá hạn' : 'Sắp đến hạn'}
                          </span>
                          <span className="font-semibold">{displayTaskTime(task.dueAt ?? task.dueDate)}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : <p className="ojt-dashboard-message pt-1">Chưa có nhiệm vụ quá hạn hoặc đến hạn trong 7 ngày tới.</p>}
              </>
            )}
          </article>
        </div>
      </section>
    </div>
  );
};

export default EnterpriseDashboard;
