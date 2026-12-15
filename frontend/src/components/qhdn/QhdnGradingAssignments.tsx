import { useEffect, useState } from 'react';
import { getQhdnGradingAssignments, type QhdnGradingAssignment } from '@/services/qhdnService';
import { Notice, errorMessage } from './QhdnUi';

export function QhdnGradingAssignments({ semesterId, companyId }: {
  semesterId: string;
  companyId: number;
}) {
  const [items, setItems] = useState<QhdnGradingAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    void getQhdnGradingAssignments(semesterId, companyId, controller.signal)
      .then(setItems)
      .catch(error => { if (!controller.signal.aborted) setError(errorMessage(error)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [semesterId, companyId]);

  return <section aria-label="Phân công thực tập" className="space-y-3 border-t border-[var(--ojt-line)] pt-3">
    <h3 className="text-sm font-semibold">Sinh viên trong kỳ OJT</h3>
    {loading && <p role="status" className="text-sm text-[var(--ojt-muted)]">Đang tải danh sách sinh viên…</p>}
    {error && <Notice>{error}</Notice>}
    <ul className="max-h-60 divide-y divide-[var(--ojt-line)] overflow-y-auto">
      {items.map(item => <li key={item.id} className="py-2">
        <p className="text-sm font-medium">{item.fullName}</p>
        <p className="text-xs text-[var(--ojt-muted)]">{item.studentCode}</p>
      </li>)}
    </ul>
  </section>;
}
