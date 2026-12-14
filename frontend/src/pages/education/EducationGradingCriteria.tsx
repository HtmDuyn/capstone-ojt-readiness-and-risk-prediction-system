import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, History, Plus, Save, Trash2, X } from 'lucide-react';
import { PageBanner } from '@/components/common/PageBanner';
import { academicService } from '@/services/educationService';
import { notifyEducation } from '@/utils/education/educationToast';
import { educationInputClass, educationPanelClass, educationPrimaryButtonClass, educationSecondaryButtonClass, educationSectionHeaderClass, educationTableHeadClass, educationTableRowClass } from '@/utils/education/educationWorkspaceUi';
import { educationDialogBodyClass, educationDialogCloseClass, educationDialogFooterClass, educationDialogHeaderClass, educationDialogPanelClass, educationDialogTitleClass, educationFormSectionClass, educationLabelClass, educationFormErrorClass, educationFormHintClass } from '@/utils/education/educationFormUi';
import { educationTableScrollClass, educationTableClass, educationTableHeaderCellClass, educationTableCellClass } from '@/utils/education/educationTableUi';
import { EmptyState, ErrorNotice, LoadingState } from '@/components/education/EducationUi';

type Criterion = { key: string; label: string; weight: number };
type CriterionDraft = Omit<Criterion, 'weight'> & { weight: string };
type Version = { id: number; ojtSemesterId: number | null; effectiveFrom: string | null; effectiveAt: string | null; name: string; criteria: Criterion[]; version: number };
const defaultCriteria: CriterionDraft[] = [
  { key: 'criterion_1', label: 'Kỹ năng chuyên ngành', weight: '60' },
  { key: 'criterion_2', label: 'Kỹ năng mềm và thái độ làm việc', weight: '40' },
];
const effectiveDateFormat = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
});
const effectiveTimeFormat = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function redistributeWeights(criteria: CriterionDraft[], target: number) {
  const weights = criteria.map(item => {
    const weight = Number(item.weight);
    return weight > 0 && weight <= 100 ? Math.round(weight * 100) : 0;
  });
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  // Round cumulative shares while reserving at least 0.01% for each row.
  let cumulativeShare = 0;
  let assigned = 0;
  return criteria.map((item, index) => {
    const share = total > 0 ? weights[index] / total : 1 / criteria.length;
    cumulativeShare += share * target;
    const remainingRows = criteria.length - index - 1;
    const roundedShare = Math.min(target - remainingRows, Math.max(assigned + 1, Math.round(cumulativeShare)));
    const weight = (roundedShare - assigned) / 100;
    assigned = roundedShare;
    return { ...item, weight: String(weight) };
  });
}

export default function EducationGradingCriteria() {
  const [versions, setVersions] = useState<Version[]>([]);
  const [name, setName] = useState('Bộ tiêu chí đánh giá OJT');
  const [criteria, setCriteria] = useState(defaultCriteria);
  const [reason, setReason] = useState('Cập nhật tỷ trọng đánh giá để phản ánh đầy đủ năng lực chuyên môn, kỹ năng phối hợp và thái độ làm việc trong kỳ thực tập.');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [issuing, setIssuing] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!issuing || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [issuing]);
  const load = async () => {
    setLoading(true);
    try {
      const data = await academicService.getOjtGradingCriteria();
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
  const invalidCriterion = criteria.findIndex(item => {
    const weight = Number(item.weight);
    return !item.label.trim() || item.label.trim().length > 120 || !Number.isFinite(weight) || weight <= 0 || weight > 100;
  });
  const criteriaError = !name.trim() ? 'Vui lòng nhập tên bộ tiêu chí.' : invalidCriterion >= 0 ? 'Tiêu chí ' + (invalidCriterion + 1) + ': nhập tên tối đa 120 ký tự và tỷ lệ lớn hơn 0, không quá 100%.' : '';
  const update = (index: number, key: 'label' | 'weight', value: string) => setCriteria(current => {
    const updated = current.map((item, i) => i === index ? { ...item, [key]: value } : item);
    if (key === 'label' || current.length === 1) return updated;

    const weight = Number(value);
    const units = Math.round(weight * 100);
    const remaining = 10000 - units;
    if (units < 1 || weight !== units / 100 || remaining < current.length - 1) return updated;

    const others = redistributeWeights(current.filter((_, i) => i !== index), remaining);
    return updated.map((item, i) => i === index ? item : others[i < index ? i : i - 1]);
  });
  const addCriterion = () => {
    const key = `criterion_${Date.now()}`;
    setCriteria(current => {
      const weights = current.map(item => Math.round(Number(item.weight) * 100));
      const total = weights.reduce((sum, weight) => sum + weight, 0);
      if (total !== 10000 || weights.some(weight => weight <= 0)) {
        return [...current, { key, label: '', weight: '' }];
      }

      const newWeight = Math.round(total / (current.length + 1));
      const adjusted = redistributeWeights(current, total - newWeight);
      return [...adjusted, { key, label: '', weight: String(newWeight / 100) }];
    });
  };
  const removeCriterion = (key: string) => {
    setCriteria(current => current.length > 1
      ? redistributeWeights(current.filter(item => item.key !== key), 10000)
      : current);
  };
  const save = async () => {
    if (busy || criteriaError || sum !== 100 || !reason.trim()) return;
    setBusy(true); setSaveError('');
    try {
      await academicService.saveOjtGradingCriteria({ name, criteria: criteria.map(item => ({ ...item, weight: Number(item.weight) })), reason });
      setIssuing(false);
      notifyEducation('Đã ban hành bộ tiêu chí mới cho các đợt chưa gửi điểm đến QHDN.');
      setReason('Cập nhật tỷ trọng đánh giá để phản ánh đầy đủ năng lực chuyên môn, kỹ năng phối hợp và thái độ làm việc trong kỳ thực tập.');
      await load();
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Không lưu được.');
    } finally { setBusy(false); }
  };
  const formatEffectiveAt = (version: Version) => {
    const value = version.effectiveAt ?? version.effectiveFrom;
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    const day = effectiveDateFormat.format(date);
    return version.effectiveAt ? `${day} ${effectiveTimeFormat.format(date)}` : day;
  };

  return <div className="mx-auto w-full max-w-7xl space-y-5">
    <PageBanner variant="education" title="Quản lý chấm điểm OJT" description="Thiết lập bộ tiêu chí dùng chung cho doanh nghiệp trên toàn hệ thống." badge="Phòng Đào tạo" />
    {error && <ErrorNotice message={error} />}

    <div className="flex justify-end">
      <button type="button" aria-haspopup="dialog" disabled={busy} onClick={() => { setCriteria(defaultCriteria); setSaveError(''); setIssuing(true); }} className={educationPrimaryButtonClass}><Plus size={17} aria-hidden="true" />Ban hành tiêu chí mới</button>
    </div>
    {issuing && <dialog ref={dialogRef} aria-labelledby="grading-criteria-title" onCancel={event => {
      event.preventDefault();
      if (!busy) setIssuing(false);
    }} className={`${educationDialogPanelClass} m-auto max-w-[min(48rem,calc(100%_-_1.5rem))] backdrop:bg-slate-900/50`}>
      <div className={educationDialogHeaderClass}>
        <div className="min-w-0">
          <h2 id="grading-criteria-title" className={educationDialogTitleClass}>Ban hành tiêu chí mới</h2>
          <p className="mt-1 text-sm leading-6 text-slate-500">Bộ tiêu chí áp dụng cho các đợt chưa có điểm gửi QHDN. Trong cùng doanh nghiệp và đợt tiếp nhận, tất cả sinh viên dùng chung một bộ tiêu chí; khi đã gửi điểm đầu tiên, bộ tiêu chí của đợt được giữ cố định.</p>
        </div>
        <button type="button" aria-label="Đóng hộp thoại" disabled={busy} onClick={() => setIssuing(false)} className={educationDialogCloseClass}><X size={19} aria-hidden="true" /></button>
      </div>
      <form className="flex min-h-0 flex-col" onSubmit={event => { event.preventDefault(); void save(); }}>
      <div className={`${educationDialogBodyClass} space-y-5`}>
        {saveError && <ErrorNotice message={saveError} />}
        <p className={educationFormHintClass}>Trường có dấu <span className="font-semibold text-orange-700">*</span> là bắt buộc.</p>
        <label className={educationLabelClass}><span>Tên bộ tiêu chí <span className="text-orange-700" aria-hidden="true">*</span></span><input aria-required="true" aria-describedby={criteriaError ? 'grading-criteria-error' : undefined} className={educationInputClass} value={name} onChange={event => setName(event.target.value)} /></label>
        <div className="space-y-3">
          {criteria.map((item, index) => <fieldset key={item.key} aria-label={`Tiêu chí ${index + 1}`} className={educationFormSectionClass}><div className="grid grid-cols-[minmax(0,1fr)_44px] items-end gap-4 md:grid-cols-[minmax(0,1fr)_128px_44px]">
            <label className={`${educationLabelClass} col-span-2 md:col-span-1`}><span>Tiêu chí <span className="text-orange-700" aria-hidden="true">*</span></span><input aria-required="true" aria-describedby={criteriaError ? 'grading-criteria-error' : undefined} className={educationInputClass} placeholder={`Nhập tên tiêu chí ${index + 1}`} value={item.label} onChange={event => update(index, 'label', event.target.value)} /></label>
            <label className={educationLabelClass}><span>Tỷ lệ (%) <span className="text-orange-700" aria-hidden="true">*</span></span><input type="number" min="0.01" max={100 - (criteria.length - 1) / 100} step="0.01" readOnly={criteria.length === 1} aria-required="true" aria-describedby={criteriaError ? 'grading-criteria-error' : undefined} className={`${educationInputClass} tabular-nums`} placeholder="Nhập tỷ lệ" value={item.weight} onChange={event => update(index, 'weight', event.target.value)} /></label>
            <button type="button" aria-label="Xóa tiêu chí" disabled={criteria.length < 2} onClick={() => removeCriterion(item.key)} className="inline-flex h-11 w-11 items-center justify-center justify-self-end rounded-xl border border-slate-200 bg-white text-red-600 transition hover:border-red-200 hover:bg-red-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500 disabled:cursor-not-allowed disabled:opacity-40"><Trash2 size={17} aria-hidden="true" /></button>
          </div></fieldset>)}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button type="button" disabled={criteria.length >= 20} onClick={addCriterion} className={`${educationSecondaryButtonClass} w-full sm:w-auto`}><Plus size={16} aria-hidden="true" />Thêm tiêu chí</button>
            <p className={`w-full max-w-full rounded-xl border px-3 py-2.5 text-center text-sm font-semibold tabular-nums sm:w-auto ${sum === 100 ? 'border-emerald-100 bg-emerald-50 text-emerald-700' : 'border-amber-100 bg-amber-50 text-amber-700'}`}>Tổng tỷ lệ: {sum.toFixed(2)}% {sum === 100 ? '✓' : '— cần bằng 100%'}</p>
          </div>
        </div>
        {criteriaError && <div id="grading-criteria-error" role="alert" className={`${educationFormErrorClass} flex items-start gap-2`}><AlertCircle size={17} className="mt-0.5 shrink-0" aria-hidden="true" /><p>{criteriaError}</p></div>}
        <label className={educationLabelClass}><span>Lý do thay đổi <span className="text-orange-700" aria-hidden="true">*</span></span><textarea aria-required="true" className={`${educationInputClass} min-h-28 resize-y leading-6`} rows={3} maxLength={2000} value={reason} onChange={event => setReason(event.target.value)} placeholder="Nêu lý do ban hành hoặc cập nhật bộ tiêu chí" /></label>
        <p className={educationFormHintClass}>Thời điểm lưu được dùng làm thời điểm hiệu lực của phiên bản.</p>
      </div>
      <div className={educationDialogFooterClass}>
        <button type="button" disabled={busy} onClick={() => setIssuing(false)} className={educationSecondaryButtonClass}>Hủy</button>
        <button type="submit" disabled={busy || sum !== 100 || !reason.trim() || Boolean(criteriaError)} className={educationPrimaryButtonClass}><Save size={17} aria-hidden="true" />{busy ? 'Đang lưu…' : 'Lưu và áp dụng toàn hệ thống'}</button>
      </div>
      </form>
    </dialog>}

    <section className={educationPanelClass}>
      <div className={`${educationSectionHeaderClass} flex items-start gap-3`}><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600"><History size={21} aria-hidden="true" /></span><div className="min-w-0"><h2 className="text-lg font-bold tracking-tight text-slate-900">Lịch sử cấu hình</h2></div></div>
      {loading && <LoadingState title="Đang tải lịch sử cấu hình…" compact={versions.length > 0} />}
      {versions.length > 0 && <div role="region" className={educationTableScrollClass} tabIndex={0} aria-label="Bảng lịch sử cấu hình chấm điểm OJT">
        <table className={`${educationTableClass} min-w-[760px]`}>
          <thead className={educationTableHeadClass}><tr>
            <th scope="col" className={educationTableHeaderCellClass}>Bộ tiêu chí</th>
            <th scope="col" className={educationTableHeaderCellClass}>Tiêu chí và tỷ lệ</th>
            <th scope="col" className={educationTableHeaderCellClass}>Thời điểm áp dụng</th>
          </tr></thead>
          <tbody>{versions.map(version => <tr key={version.id} className={educationTableRowClass}>
            <td className={`${educationTableCellClass} font-medium text-slate-800`}>{version.name}</td>
            <td className={educationTableCellClass}><div className="flex flex-wrap gap-2">{version.criteria.map(item => <span key={item.key} className="rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">{item.label}: <strong>{item.weight}%</strong></span>)}</div></td>
            <td className={`${educationTableCellClass} whitespace-nowrap`}>{formatEffectiveAt(version)}</td>
          </tr>)}</tbody>
        </table>
      </div>}
      {!loading && !error && !versions.length && <EmptyState title="Chưa có phiên bản cấu hình." icon={<History size={22} />} />}
    </section>
  </div>;
}
