import { useEffect, useState, type FormEvent } from 'react';
import { changeQhdnOfficialSemester, getQhdnGradingAssignments, type QhdnGradingAssignment } from '@/services/qhdnService';
import { notifyQhdn } from '@/utils/qhdn/qhdnToast';
import { Notice, errorMessage } from './QhdnUi';
import { workflowPrimary, workflowSecondary } from './StudentWorkflowUi';

export function QhdnGradingAssignments({ semesterId, companyId, periods, onSaved }: {
  semesterId: string;
  companyId: number;
  periods: { id: number; name: string; ojtSemesterId: number | null }[];
  onSaved: () => void;
}) {
  const [items, setItems] = useState<QhdnGradingAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<QhdnGradingAssignment | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void getQhdnGradingAssignments(semesterId, companyId, controller.signal)
      .then(setItems)
      .catch(error => { if (!controller.signal.aborted) setError(errorMessage(error)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [semesterId, companyId]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || saving) return;
    const data = new FormData(event.currentTarget);
    setSaving(true);
    setError('');
    try {
      await changeQhdnOfficialSemester(editing.id, Number(data.get('period')), String(data.get('reason') ?? '').trim());
      notifyQhdn('Đã chuyển hồ sơ sang kỳ OJT chính thức đã chọn.');
      onSaved();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return <section aria-label="Phân công thực tập" className="space-y-3 border-t border-[var(--ojt-line)] pt-3">
    <h3 className="text-sm font-semibold">Sinh viên trong kỳ OJT</h3>
    {loading && <p role="status" className="text-sm text-[var(--ojt-muted)]">Đang tải danh sách sinh viên…</p>}
    {error && <Notice>{error}</Notice>}
    {editing ? <form onSubmit={event => void save(event)} className="space-y-3">
      <p className="text-sm font-medium">{editing.fullName} ({editing.studentCode})</p>
      <label className="block text-sm">Kỳ OJT chính thức
        <select name="period" className="qhdn-page-field mt-1" defaultValue="" required disabled={saving}>
          <option value="" disabled>Chọn kỳ OJT</option>
          {periods.filter(period => period.ojtSemesterId !== editing.officialSemesterId)
            .map(period => <option key={period.id} value={period.id}>{period.name}</option>)}
        </select>
      </label>
      <p className="text-xs text-[var(--ojt-muted)]">Ngày thực tập của hồ sơ sẽ lấy theo kỳ được chọn.</p>
      <label className="block text-sm">Lý do đổi kỳ
        <textarea name="reason" className="qhdn-page-field mt-1" rows={2} maxLength={2000} required disabled={saving} />
      </label>
      <div className="flex justify-end gap-2">
        <button type="button" className={workflowSecondary} disabled={saving} onClick={() => { setEditing(null); setError(''); }}>Hủy</button>
        <button type="submit" className={workflowPrimary} disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu kỳ OJT'}</button>
      </div>
    </form> : <ul className="max-h-60 divide-y divide-[var(--ojt-line)] overflow-y-auto">
      {items.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
        <div>
          <p className="text-sm font-medium">{item.fullName}</p>
          <p className="text-xs text-[var(--ojt-muted)]">{item.studentCode}</p>
        </div>
        {item.editable && <button type="button" className="qhdn-page-button" onClick={() => setEditing(item)}>
          Đổi kỳ OJT
        </button>}
      </li>)}
    </ul>}
  </section>;
}
