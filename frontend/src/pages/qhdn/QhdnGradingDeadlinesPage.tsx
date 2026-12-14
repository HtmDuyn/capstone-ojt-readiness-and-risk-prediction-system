import { useEffect, useState } from 'react';
import { QhdnGradingDeadlines } from '@/components/qhdn/QhdnGradingDeadlines';
import { QhdnPageHeader } from '@/components/qhdn/QhdnPageHeader';
import { errorMessage, Notice } from '@/components/qhdn/QhdnUi';
import { AcademicPeriodFilter } from '@/components/qhdn/StudentWorkflowUi';
import { useQhdnAcademicPeriods } from '@/hooks/qhdn/useQhdnAcademicPeriods';
import { listRecruitmentRoundTargets, listRegistrationWindows } from '@/services/qhdnService';
import { linkedOjtSemesterId } from '@/utils/qhdn/qhdnAcademicPeriods';
import { displayTaskTime, vietnamTaskMinute } from '@/utils/shared/taskTime';
import { loadAllPages } from '@/utils/shared/loadAllPages';
import type { AcademicPeriodItem } from '@/types/qhdn/qhdnTypes';

function GradingPeriodSummary({ label, period, loading }: {
  label: string;
  period?: AcademicPeriodItem;
  loading: boolean;
}) {
  return <div className="min-w-0 px-4 py-3 sm:px-5">
    <dt className="text-xs font-medium text-[var(--ojt-muted)]">{label}</dt>
    <dd className="mt-1 text-sm font-semibold text-[var(--ojt-ink)]">
      {loading ? 'Đang tải…' : period?.name ?? 'Chưa xác định'}
    </dd>
    {!loading && period?.startDate && period.endDate && <dd className="mt-1 text-xs tabular-nums text-[var(--ojt-muted)]">
      {displayTaskTime(period.startDate.slice(0, 10))} – {displayTaskTime(period.endDate.slice(0, 10))}
    </dd>}
  </div>;
}

export default function QhdnGradingDeadlinesPage() {
  const selection = useQhdnAcademicPeriods('', false, true, true);
  const { loading, error } = selection;
  const currentPeriod = selection.periods.find(period => period.status === 'ACTIVE');
  const currentPeriodId = currentPeriod?.id;
  const recruitingId = linkedOjtSemesterId(currentPeriod);
  const [roundTargets, setRoundTargets] = useState<{ periodId: number; ids: Set<number>; error: string } | null>(null);
  const [revision, setRevision] = useState(0);
  const [now, setNow] = useState(vietnamTaskMinute);
  const targets = roundTargets?.periodId === currentPeriodId ? roundTargets : null;
  const waitingForTargets = !!currentPeriodId && !targets;
  const defaultOfficialPeriod = selection.filteredPeriods
    .filter(period => targets?.ids.has(linkedOjtSemesterId(period) ?? 0))
    .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
  const selectedPeriod = selection.requestedPeriodId ? selection.selectedPeriod : defaultOfficialPeriod ?? selection.selectedPeriod;
  const semesterId = String(linkedOjtSemesterId(selectedPeriod) ?? '');
  const periodSelection = { ...selection, selectedPeriod, semesterId, periodId: selectedPeriod ? String(selectedPeriod.id) : '' };

  useEffect(() => {
    const refreshTime = () => setNow(vietnamTaskMinute());
    const timer = window.setInterval(refreshTime, 1000);
    window.addEventListener('focus', refreshTime);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshTime);
    };
  }, []);

  useEffect(() => {
    if (!currentPeriodId) return;
    const controller = new AbortController();
    const readRegistration = recruitingId
      ? loadAllPages(page => listRegistrationWindows({ ojtSemesterId: recruitingId, status: 'OPEN', page, limit: 100 }, controller.signal)
        .then(response => response.data), controller.signal)
      : Promise.resolve([]);
    void Promise.allSettled([listRecruitmentRoundTargets(currentPeriodId, controller.signal), readRegistration])
      .then(results => {
        if (controller.signal.aborted) return;
        const ids = new Set<number>();
        let lookupError = '';
        for (const result of results) {
          if (result.status === 'rejected') {
            lookupError ||= errorMessage(result.reason);
            continue;
          }
          for (const round of result.value) {
            if (round.status === 'OPEN' && round.officialOjtSemesterId) ids.add(round.officialOjtSemesterId);
          }
        }
        setRoundTargets({ periodId: currentPeriodId, ids, error: lookupError });
      });
    return () => controller.abort();
  }, [currentPeriodId, recruitingId, revision]);

  const transferPeriods = selection.periods.flatMap(period => {
    const id = linkedOjtSemesterId(period);
    return period.status !== 'CLOSED' ? [{ id: period.id, name: period.name, ojtSemesterId: id }] : [];
  });

  return (
    <div className="qhdn-page qhdn-page--warm">
      <QhdnPageHeader title="Hạn chấm điểm"
        description="Thiết lập hạn chấm điểm và theo dõi tiến độ theo kỳ thực tập chính thức của sinh viên." />
      <div className="qhdn-page-panel">
        <dl aria-label="Học kỳ hiện tại và kỳ xét hạn chấm điểm"
          className="grid divide-y divide-[var(--ojt-line)] border-b border-[var(--ojt-line)] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <GradingPeriodSummary label="Học kỳ đang diễn ra" period={currentPeriod} loading={loading && !currentPeriod} />
          <GradingPeriodSummary label="Kỳ thực tập chính thức được xét hạn" period={selectedPeriod}
            loading={waitingForTargets || (loading && !selectedPeriod)} />
        </dl>
        <div className="qhdn-page-toolbar space-y-3">
          <div className="grid max-w-xl items-end gap-3 sm:grid-cols-[1fr_1.5fr]">
            <AcademicPeriodFilter selection={periodSelection} disabled={waitingForTargets} layout="grid" controlClassName="qhdn-page-field"
              periodLabel="Kỳ thực tập chính thức" />
          </div>
          {selectedPeriod && targets?.ids.has(Number(semesterId)) && currentPeriod && <p className="text-xs text-[var(--ojt-muted)]">
            Kỳ thực tập của sinh viên thuộc đợt tuyển đang mở trong {currentPeriod.name}.
          </p>}
        </div>
        {error && <div className="px-5 pt-4"><Notice>{error}</Notice></div>}
        {targets?.error && <div className="space-y-2 px-5 pt-4">
          <Notice>Không tải được đầy đủ kỳ thực tập từ các đợt đang mở. Bạn có thể chọn kỳ thực tập từ bộ lọc.</Notice>
          <button type="button" className="qhdn-page-button" onClick={() => setRevision(value => value + 1)}>Tải lại thông tin đợt tuyển</button>
        </div>}
        {waitingForTargets ? <p role="status" className="px-5 py-4 text-sm text-[var(--ojt-muted)]">Đang xác định kỳ thực tập của đợt đang mở…</p>
        : <QhdnGradingDeadlines key={semesterId} semesterId={semesterId}
          semesterName={selectedPeriod?.name} loadingSemester={loading} transferPeriods={transferPeriods}
          semesterEndDate={selectedPeriod?.endDate}
          now={now}
          onTransfer={selection.reload} />}
      </div>
    </div>
  );
}
