import { QhdnGradingDeadlines } from '@/components/qhdn/QhdnGradingDeadlines';
import { QhdnPageHeader } from '@/components/qhdn/QhdnPageHeader';
import { Notice } from '@/components/qhdn/QhdnUi';
import { AcademicPeriodFilter } from '@/components/qhdn/StudentWorkflowUi';
import { useQhdnAcademicPeriods } from '@/hooks/qhdn/useQhdnAcademicPeriods';

export default function QhdnGradingDeadlinesPage() {
  const selection = useQhdnAcademicPeriods('', false, true);
  const { semesterId, selectedPeriod, loading, error } = selection;

  return (
    <div className="qhdn-page qhdn-page--warm">
      <QhdnPageHeader title="Hạn chấm điểm"
        description="Thiết lập hạn chấm điểm theo học kỳ, theo dõi tiến độ và gia hạn cho từng doanh nghiệp." />
      <div className="qhdn-page-panel">
        <div className="qhdn-page-toolbar">
          <div className="grid max-w-xl items-end gap-3 sm:grid-cols-[1fr_1.5fr]">
            <AcademicPeriodFilter selection={selection} layout="grid" controlClassName="qhdn-page-field" />
          </div>
        </div>
        {error && <div className="px-5 pt-4"><Notice>{error}</Notice></div>}
        <QhdnGradingDeadlines key={semesterId} semesterId={semesterId}
          semesterName={selectedPeriod?.name} loadingSemester={loading} />
      </div>
    </div>
  );
}
