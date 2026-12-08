import { useEffect, useState } from 'react';
import { PageBanner } from '@/components/common/PageBanner';
import { RetakeClassProposals } from '@/components/education/RetakeClassProposals';
import { academicReportingService as reports } from '@/services/educationService';
import type { ReportPeriod } from '@/types/education/reporting.types';
import { useEducationCacheRefresh } from '@/hooks/education/useEducationCacheRefresh';
import { educationSecondaryButtonClass } from '@/components/education/EducationWorkspaceUi';
import { ErrorNotice } from '@/components/education/EducationUi';

export default function EducationSupportClassDemand() {
  const [periods, setPeriods] = useState<ReportPeriod[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEducationCacheRefresh(['/academic-periods:'],()=>setAttempt(value=>value+1));

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    reports.periods(controller.signal)
      .then(periods => {
        if (controller.signal.aborted) return;
        setPeriods(periods);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError('Không tải được danh sách học kỳ.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);

  return (
    <div className="space-y-6">
      <PageBanner variant="education" title="Nhu cầu lớp hỗ trợ" description="Đề xuất lớp học lại trong Block 3 của học kỳ được chọn." badge="Phòng Đào tạo" />
      {error ? (
        <ErrorNotice message={error} action={<button type="button" className={educationSecondaryButtonClass} onClick={() => setAttempt(value => value + 1)}>Thử lại</button>} />
      ) : (
        <RetakeClassProposals periods={periods} catalogLoading={loading} />
      )}
    </div>
  );
}
