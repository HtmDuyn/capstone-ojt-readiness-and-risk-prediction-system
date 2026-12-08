import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ClipboardCheck, History, Plus, Save, Trash2 } from 'lucide-react';
import { PageBanner } from '@/components/common/PageBanner';
import { academicService } from '@/services/educationService';
import { notifyEducation } from '@/utils/education/educationToast';
import { educationPanelBodyClass, educationInputClass, educationPanelClass, educationPrimaryButtonClass, educationSecondaryButtonClass, educationSectionHeaderClass, educationTableHeadClass, educationTableRowClass } from '@/components/education/EducationWorkspaceUi';
import { educationFormSectionClass, educationLabelClass, educationFormErrorClass, educationFormHintClass } from '@/components/education/EducationFormUi';
import { educationTableScrollClass, educationTableClass, educationTableHeaderCellClass, educationTableCellClass, educationTableCodeClass } from '@/components/education/EducationTableUi';
import { EmptyState, ErrorNotice, LoadingState } from '@/components/education/EducationUi';

type Criterion = { key: string; label: string; weight: number };
type Semester = { id: number; code: string; name: string; startDate: string; endDate: string; status: string };
type Version = { id: number; ojtSemesterId: number | null; effectiveFrom: string | null; effectiveAt: string | null; name: string; criteria: Criterion[]; version: number };

export default function EducationGradingCriteria() {
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [versions, setVersions] = useState<Version[]>([]);
  const [name, setName] = useState('Bộ tiêu chí đánh giá OJT');
  const [criteria, setCriteria] = useState<Criterion[]>([
    { key: 'criterion_1', label: 'Kỹ năng chuyên ngành', weight: 40 },
    { key: 'criterion_2', label: 'Kỹ năng mềm', weight: 30 },
    { key: 'criterion_3', label: 'Thái độ', weight: 30 },
  ]);
  const [reason, setReason] = useState('Cập nhật tỷ trọng đánh giá để phản ánh đầy đủ năng lực chuyên môn, kỹ năng phối hợp và thái độ làm việc trong kỳ thực tập.');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = async () => {
    setLoading(true);
    try {
      const data = await academicService.getOjtGradingCriteria();
      setSemesters(data.semesters);
      setVersions(data.items);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được cấu hình.');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { void load(); }, []);
  const sum = useMemo(() => Math.round(criteria.reduce((total, item) => total + (Number(item.weight) || 0), 0) * 100) / 100, [criteria]);
  const invalidCriterion = criteria.findIndex(item => !item.label.trim() || item.label.trim().length > 120 || !Number.isFinite(item.weight) || item.weight <= 0 || item.weight > 100);
  const criteriaError = !name.trim() ? 'Vui lòng nhập tên bộ tiêu chí.' : invalidCriterion >= 0 ? 'Tiêu chí ' + (invalidCriterion + 1) + ': nhập tên tối đa 120 ký tự và tỷ lệ lớn hơn 0, không quá 100%.' : '';
  const update = (index: number, key: keyof Criterion, value: string) => setCriteria(old => old.map((item, i) => i === index ? { ...item, [key]: key === 'weight' ? Number(value) : value } : item));
  const save = async () => {
    if (criteriaError) { setError(criteriaError); return; }
    if (sum !== 100) { setError('Tổng tỷ lệ phải bằng đúng 100%.'); return; }
    if (!reason.trim()) { setError('Nhập lý do thay đổi để lưu lịch sử.'); return; }
    setBusy(true); setError('');
    try {
      await academicService.saveOjtGradingCriteria({ name, criteria, reason });
      notifyEducation('Đã ban hành bộ tiêu chí mới cho các đợt chưa gửi điểm đến QHDN.');
      setReason('Cập nhật tỷ trọng đánh giá để phản ánh đầy đủ năng lực chuyên môn, kỹ năng phối hợp và thái độ làm việc trong kỳ thực tập.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không lưu được.');
    } finally { setBusy(false); }
  };
  const formatEffectiveAt = (version: Version) => version.effectiveAt
    ? new Date(version.effectiveAt).toLocaleString('vi-VN')
    : version.effectiveFrom ?? '—';

  return <div className="mx-auto w-full max-w-7xl space-y-5">
    <PageBanner variant="education" title="Quản lý chấm điểm OJT" description="Thiết lập bộ tiêu chí dùng chung cho doanh nghiệp trên toàn hệ thống." badge="Phòng Đào tạo" />
    {error && <ErrorNotice message={error} />}

    <section className={educationPanelClass}>
      <div className={`${educationSectionHeaderClass} flex items-start gap-3`}><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600"><ClipboardCheck size={21} aria-hidden="true" /></span><div className="min-w-0"><h2 className="text-lg font-bold tracking-tight text-slate-900">Phiên bản tiêu chí mới</h2><p className="mt-1 text-sm leading-6 text-slate-500">Bộ tiêu chí áp dụng cho các đợt chưa có điểm gửi QHDN. Trong cùng doanh nghiệp và đợt tiếp nhận, tất cả sinh viên dùng chung một bộ tiêu chí; khi đã gửi điểm đầu tiên, bộ tiêu chí của đợt được giữ cố định.</p></div></div>
      <div className={`${educationPanelBodyClass} space-y-5`}>
        <p className={educationFormHintClass}>Trường có dấu <span className="font-semibold text-orange-700">*</span> là bắt buộc.</p>
        <label className={educationLabelClass}><span>Tên bộ tiêu chí <span className="text-orange-700" aria-hidden="true">*</span></span><input aria-required="true" aria-describedby={criteriaError ? 'grading-criteria-error' : undefined} className={educationInputClass} value={name} onChange={event => setName(event.target.value)} /></label>
        <div className="space-y-3">
          {criteria.map((item, index) => <fieldset key={item.key} aria-label={`Tiêu chí ${index + 1}`} className={educationFormSectionClass}><div className="grid grid-cols-[minmax(0,1fr)_44px] items-end gap-4 md:grid-cols-[minmax(0,1fr)_128px_44px]">
            <label className={`${educationLabelClass} col-span-2 md:col-span-1`}><span>Tiêu chí <span className="text-orange-700" aria-hidden="true">*</span></span><input aria-required="true" aria-describedby={criteriaError ? 'grading-criteria-error' : undefined} className={educationInputClass} value={item.label} onChange={event => update(index, 'label', event.target.value)} /></label>
            <label className={educationLabelClass}><span>Tỷ lệ (%) <span className="text-orange-700" aria-hidden="true">*</span></span><input type="number" min="0.01" max="100" step="0.01" aria-required="true" aria-describedby={criteriaError ? 'grading-criteria-error' : undefined} className={`${educationInputClass} tabular-nums`} value={item.weight} onChange={event => update(index, 'weight', event.target.value)} /></label>
            <button type="button" aria-label="Xóa tiêu chí" disabled={criteria.length < 2} onClick={() => setCriteria(old => old.filter((_, i) => i !== index))} className="inline-flex h-11 w-11 items-center justify-center justify-self-end rounded-xl border border-slate-200 bg-white text-red-600 transition hover:border-red-200 hover:bg-red-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500 disabled:cursor-not-allowed disabled:opacity-40"><Trash2 size={17} aria-hidden="true" /></button>
          </div></fieldset>)}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button type="button" disabled={criteria.length >= 20} onClick={() => setCriteria(old => [...old, { key: `criterion_${Date.now()}`, label: '', weight: 0 }])} className={`${educationSecondaryButtonClass} w-full sm:w-auto`}><Plus size={16} aria-hidden="true" />Thêm tiêu chí</button>
            <p className={`w-full max-w-full rounded-xl border px-3 py-2.5 text-center text-sm font-semibold tabular-nums sm:w-auto ${sum === 100 ? 'border-emerald-100 bg-emerald-50 text-emerald-700' : 'border-amber-100 bg-amber-50 text-amber-700'}`}>Tổng tỷ lệ: {sum.toFixed(2)}% {sum === 100 ? '✓' : '— cần bằng 100%'}</p>
          </div>
        </div>
        {criteriaError && <div id="grading-criteria-error" role="alert" className={`${educationFormErrorClass} flex items-start gap-2`}><AlertCircle size={17} className="mt-0.5 shrink-0" aria-hidden="true" /><p>{criteriaError}</p></div>}
        <label className={educationLabelClass}><span>Lý do thay đổi <span className="text-orange-700" aria-hidden="true">*</span></span><textarea aria-required="true" className={`${educationInputClass} min-h-28 resize-y leading-6`} rows={3} maxLength={2000} value={reason} onChange={event => setReason(event.target.value)} placeholder="Nêu lý do ban hành hoặc cập nhật bộ tiêu chí" /></label>
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5"><p className={`${educationFormHintClass} max-w-md`}>Thời điểm lưu được dùng làm thời điểm hiệu lực của phiên bản.</p><button type="button" onClick={() => void save()} disabled={busy || sum !== 100 || !reason.trim() || Boolean(criteriaError)} className={`${educationPrimaryButtonClass} w-full sm:w-auto`}><Save size={17} aria-hidden="true" />{busy ? 'Đang lưu…' : 'Lưu và áp dụng toàn hệ thống'}</button></div>
      </div>
    </section>

    <section className={educationPanelClass}>
      <div className={`${educationSectionHeaderClass} flex items-start gap-3`}><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600"><History size={21} aria-hidden="true" /></span><div className="min-w-0"><h2 className="text-lg font-bold tracking-tight text-slate-900">Lịch sử cấu hình</h2><p className="mt-1 text-sm leading-6 text-slate-500">Thời điểm áp dụng và phạm vi của từng phiên bản</p></div></div>
      {loading && <LoadingState title="Đang tải lịch sử cấu hình…" compact={versions.length > 0} />}
      {versions.length > 0 && <div role="region" className={educationTableScrollClass} tabIndex={0} aria-label="Bảng lịch sử cấu hình chấm điểm OJT">
        <table className={`${educationTableClass} min-w-[760px]`}>
          <thead className={educationTableHeadClass}><tr>
            <th scope="col" className={educationTableHeaderCellClass}>Phạm vi</th>
            <th scope="col" className={educationTableHeaderCellClass}>Phiên bản</th>
            <th scope="col" className={educationTableHeaderCellClass}>Tiêu chí và tỷ lệ</th>
            <th scope="col" className={educationTableHeaderCellClass}>Thời điểm áp dụng</th>
          </tr></thead>
          <tbody>{versions.map(version => <tr key={version.id} className={educationTableRowClass}>
            <td className={`${educationTableCellClass} font-medium text-slate-800`}>{version.ojtSemesterId == null ? 'Toàn hệ thống' : `Kỳ OJT ${semesters.find(semester => semester.id === version.ojtSemesterId)?.code ?? version.ojtSemesterId} · phiên bản cũ`}</td>
            <td className={`${educationTableCellClass} tabular-nums`}><span className={educationTableCodeClass}>v{version.version}</span></td>
            <td className={educationTableCellClass}><div className="flex flex-wrap gap-2">{version.criteria.map(item => <span key={item.key} className="rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">{item.label}: <strong>{item.weight}%</strong></span>)}</div></td>
            <td className={`${educationTableCellClass} whitespace-nowrap`}>{formatEffectiveAt(version)}</td>
          </tr>)}</tbody>
        </table>
      </div>}
      {!loading && !error && !versions.length && <EmptyState title="Chưa có phiên bản cấu hình." icon={<History size={22} />} />}
    </section>
  </div>;
}
