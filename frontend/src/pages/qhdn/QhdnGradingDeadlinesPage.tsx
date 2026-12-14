import { useEffect, useMemo, useState } from 'react';
import { QhdnGradingDeadlines } from '@/components/qhdn/QhdnGradingDeadlines';
import { QhdnPageHeader } from '@/components/qhdn/QhdnPageHeader';
import { Notice } from '@/components/qhdn/QhdnUi';
import { AcademicPeriodFilter } from '@/components/qhdn/StudentWorkflowUi';
import { useQhdnAcademicPeriods } from '@/hooks/qhdn/useQhdnAcademicPeriods';
import { getQhdnGradingTargets } from '@/services/qhdnService';
import { linkedOjtSemesterId } from '@/utils/qhdn/qhdnAcademicPeriods';
import { displayTaskTime, vietnamTaskMinute } from '@/utils/shared/taskTime';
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
  const [roundTargets, setRoundTargets] = useState<Awaited<ReturnType<typeof getQhdnGradingTargets>> | null>(null);
  const [targetError, setTargetError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [now, setNow] = useState(vietnamTaskMinute);
  const currentPeriodId = currentPeriod?.id;
  const targetIds = useMemo(() => new Set(roundTargets?.filter(target => target.periodId === currentPeriodId)
    .map(target => target.semesterId)), [roundTargets, currentPeriodId]);
  const waitingForTargets = !!currentPeriodId && !roundTargets && !targetError && !selection.requestedPeriodId;
  const defaultOfficialPeriod = useMemo(() => selection.filteredPeriods
    .filter(period => targetIds.has(linkedOjtSemesterId(period) ?? 0))
    .sort((a, b) => a.startDate.localeCompare(b.startDate))[0], [selection.filteredPeriods, targetIds]);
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
    const controller = new AbortController();
    void getQhdnGradingTargets(controller.signal)
      .then(targets => {
        if (!controller.signal.aborted) setRoundTargets(targets);
      })
      .catch(() => {
        if (!controller.signal.aborted) setTargetError(true);
      });
    return () => controller.abort();
  }, [revision]);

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
            <AcademicPeriodFilter selection={periodSelection} layout="grid" controlClassName="qhdn-page-field"
              periodLabel="Kỳ thực tập chính thức" />
          </div>
          {selectedPeriod && targetIds.has(Number(semesterId)) && currentPeriod && <p className="text-xs text-[var(--ojt-muted)]">
            Kỳ thực tập của sinh viên thuộc đợt tuyển đang mở trong {currentPeriod.name}.
          </p>}
        </div>
        {error && <div className="px-5 pt-4"><Notice>{error}</Notice></div>}
        {targetError && currentPeriod && <div className="space-y-2 px-5 pt-4">
          <Notice>Không tải được kỳ thực tập từ các đợt đang mở. Bạn có thể chọn kỳ thực tập từ bộ lọc.</Notice>
          <button type="button" className="qhdn-page-button" onClick={() => {
            setTargetError(false);
            setRevision(value => value + 1);
          }}>Tải lại thông tin đợt tuyển</button>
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
