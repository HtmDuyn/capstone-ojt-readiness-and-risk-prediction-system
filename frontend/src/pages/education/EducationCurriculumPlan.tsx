import { PageBanner } from "@/components/common/PageBanner";
import { EmptyState, ErrorNotice, LoadingState } from '@/components/education/EducationUi';
import { educationTableScrollClass, educationTableClass, educationTableHeaderCellClass, educationTableCellClass, educationTableCodeClass } from '@/components/education/EducationTableUi';
import { CurriculumImportActions } from "@/components/education/CurriculumImportActions";
import { educationPanelBodyClass, educationFilterClass, educationInputClass, educationPanelClass, educationSectionHeaderClass, educationTableHeadClass, educationTableRowClass } from '@/components/education/EducationWorkspaceUi';
import { curriculumService } from '@/services/educationService';
import { getAllItems } from "@/services/educationService";
import type { CurriculumDetail, CurriculumSummary, Major } from '@/types/education/curriculum.types';
import { BookOpen, GraduationCap, Layers3, LibraryBig, ListChecks } from 'lucide-react';
import React from "react";
import { useEducationCacheRefresh } from '@/hooks/education/useEducationCacheRefresh';
import { curriculumEntryKindLabel, groupCurriculumCombos } from '@/utils/education/curriculumDisplay';
const EducationCurriculumPlan: React.FC = () => {
  const [majors, setMajors] = React.useState<Major[]>([]),
    [programs, setPrograms] = React.useState<CurriculumSummary[]>([]),
    [majorId, setMajorId] = React.useState(""),
    [programId, setProgramId] = React.useState("");
  const [detail, setDetail] = React.useState<CurriculumDetail | null>(null),
    [error, setError] = React.useState(""),
    [loading, setLoading] = React.useState(false),
    [refresh, setRefresh] = React.useState(0);
  useEducationCacheRefresh(['/majors:','/curricula:',`/curricula/${programId}:`],()=>setRefresh(value=>value+1));
  const [descriptionExpanded, setDescriptionExpanded] = React.useState(false);
  const defaultsApplied = React.useRef(false);
  React.useEffect(() => {
    const c = new AbortController();
    setError("");
    setLoading(true);
    Promise.all([
      getAllItems<Major>("/majors", {}, c.signal),
      getAllItems<CurriculumSummary>("/curricula", {}, c.signal),
    ])
      .then(([m, p]) => {
        if (c.signal.aborted) return;
        setMajors(m);
        setPrograms(p);
        if (!defaultsApplied.current) {
          defaultsApplied.current = true;
          const defaultMajor = m.find(major => {
            const name = major.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
            return name === 'he thong thong tin' || name === 'information systems';
          }) ?? m.find(major => major.code.toUpperCase() === 'IS');
          if (defaultMajor) {
            const defaultProgram = p.filter(program => program.majorId === defaultMajor.id)
              .sort((a, b) => (b.effectiveYear ?? 0) - (a.effectiveYear ?? 0) || b.id - a.id)[0];
            setMajorId(String(defaultMajor.id));
            setProgramId(defaultProgram ? String(defaultProgram.id) : '');
          }
        }
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false);
      });
    return () => c.abort();
  }, [refresh]);
  React.useEffect(() => {
    let active = true;
    setDetail(null);
    setDescriptionExpanded(false);
    if (!programId) return;
    setError("");
    setLoading(true);
    curriculumService
      .getCurriculumDetail(Number(programId))
      .then((r) => {
        if (active) setDetail(r.data);
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [programId, refresh]);
  const selectedMajor = majors.find((m) => String(m.id) === majorId);
  const description = detail?.description?.trim() ?? "";
  const hasLongDescription = description.length > 240;
  const visibleCourses = React.useMemo(() => {
    if (!detail) return [];
    const comboCodes = new Set(detail.combos.map(combo => combo.code.trim().toUpperCase()));
    return detail.courses.filter(course =>
      course.entryKind !== 'COMBO_SLOT' && !comboCodes.has(course.courseCode.trim().toUpperCase()),
    );
  }, [detail]);
  const prerequisiteByCourse = React.useMemo(() => {
    const labels = new Map<number, string>();
    if (!detail) return labels;
    const codes = new Map([
      ...detail.courses.map(course => [course.courseId, course.courseCode] as const),
      ...detail.combos.flatMap(combo => combo.courses.map(course => [course.courseId, course.courseCode] as const)),
    ]);
    for (const group of detail.prerequisites) {
      const members = group.prerequisiteCourseIds.map(id => codes.get(id) ?? `ID ${id}`).join(' or ');
      labels.set(group.courseId, [labels.get(group.courseId), members].filter(Boolean).join(', '));
    }
    return labels;
  }, [detail]);
  return (
    <div className="space-y-6">
      <PageBanner
        variant="education"
        title="Khung chương trình đào tạo"
        description="Nhập và tra cứu khung chương trình, môn học và combo. Không sửa, xóa hoặc thay thế dữ liệu đã nhập."
        badge="Phòng Đào tạo"
      />
      <section className="min-w-0 space-y-6">
        <div className={educationPanelClass}>
        <div className={educationSectionHeaderClass}>
          <div className="flex items-start gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-2xl border border-orange-100 bg-orange-50 text-orange-600"><LibraryBig size={22}/></span><div><p className="text-xs font-semibold text-slate-500">Tra cứu học vụ</p><h2 className="mt-1 text-lg font-bold text-slate-900">Chọn khung chương trình</h2><p className="mt-1 text-sm text-slate-500">Lọc theo chuyên ngành để xem môn học, tín chỉ và các combo.</p></div></div>
        </div>
        <div className={educationPanelBodyClass}>
        <div className={`${educationFilterClass} grid grid-cols-1 items-end gap-4 md:grid-cols-2`}>
          <label className="min-w-0 space-y-2 text-xs font-semibold text-slate-600"><span>Chuyên ngành</span>
          <select
            aria-label="Chuyên ngành"
            className={educationInputClass}
            value={majorId}
            onChange={(e) => {
              defaultsApplied.current = true;
              setMajorId(e.target.value);
              setProgramId("");
            }}
          >
            <option value="">Tất cả chuyên ngành</option>
            {majors.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          </label>
          <label className="min-w-0 space-y-2 text-xs font-semibold text-slate-600"><span>Khung chương trình</span>
          <select
            aria-label="Khung chương trình"
            className={educationInputClass}
            value={programId}
            onChange={(e) => { defaultsApplied.current = true; setProgramId(e.target.value); }}
          >
            <option value="">Chọn khung chương trình</option>
            {programs
              .filter((p) => !majorId || String(p.majorId) === majorId)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
          </select>
          </label>
          <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-4 md:col-span-2">
          <CurriculumImportActions
            majors={majors}
            selectedMajorCode={selectedMajor?.code ?? null}
            curriculumDetail={detail}
            onCommitted={() => setRefresh((v) => v + 1)}
          />
          </div>
        </div>
        </div>
        </div>
        {(loading || (!defaultsApplied.current && !error)) && <LoadingState framed compact title="Đang tải dữ liệu..." />}
        {error && <ErrorNotice message={error} />}
        {!programId && !loading && !error && defaultsApplied.current && <EmptyState framed title="Chọn khung đã nhập để xem" description="Sử dụng chức năng import để thêm khung mới." icon={<LibraryBig size={22} />} />}
        {detail && (
          <>
            <div className={educationPanelClass}>
            <div className={educationSectionHeaderClass}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0"><p className="inline-flex max-w-full whitespace-normal break-all rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-600">{detail.code}</p><h2 className="mt-2 break-words text-lg font-bold leading-snug text-slate-900">{detail.name}</h2><p className="mt-1 break-words text-sm text-slate-500">{detail.majorName}</p></div>
                <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600"><GraduationCap size={15} className="text-orange-600"/>Khung chương trình</span>
              </div>
              <dl className="mt-5 grid gap-3 sm:grid-cols-6 2xl:grid-cols-5">
                {([
                  ['Tổng tín chỉ', detail.totalCredits, BookOpen],
                  ['Mức tín chỉ xét điều kiện OJT', detail.eligibilityCredits ?? 'Chưa cấu hình', GraduationCap],
                  ['Ngưỡng điểm đạt OJT', detail.ojtPassScore == null ? 'Chưa cấu hình' : `${detail.ojtPassScore}/10`, GraduationCap],
                  ['Môn học', detail.courses.length, ListChecks],
                  ['Tổng combo', detail.combos.length, Layers3],
                ] as const).map(([label, value, Icon], index) => (
                  <div key={String(label)} className={`flex min-w-0 items-center gap-3 rounded-2xl border border-slate-200/70 bg-white px-4 py-3 ${index < 2 ? 'sm:col-span-3' : 'sm:col-span-2'} 2xl:col-span-1`}>
                    <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600"><Icon size={18}/></span>
                    <span className="min-w-0"><dt className="text-xs font-medium text-slate-500">{label}</dt><dd className="mt-0.5 break-words text-sm font-bold text-slate-900">{value}</dd></span>
                  </div>
                ))}
              </dl>
              {detail.combos.length > 0 && (
                <div className="mt-4">
                  <h3 className="text-sm font-semibold text-slate-800">Số lượng combo theo nhóm</h3>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {groupCurriculumCombos(detail.combos).map(group => (
                      <div key={group.prefix} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                        <p className="text-sm font-medium text-slate-600">{group.label}</p>
                        <p className="mt-1 text-xl font-bold text-slate-900">{group.items.length}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className={`${educationPanelBodyClass} space-y-5 sm:space-y-6`}>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-800">Mô tả khung chương trình</h3>
                <p className={`mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700 ${hasLongDescription && !descriptionExpanded ? 'line-clamp-3' : ''}`}>
                  {description || 'Chưa có mô tả'}
                </p>
                {hasLongDescription && <button type="button" onClick={() => setDescriptionExpanded(value => !value)} aria-expanded={descriptionExpanded} className="mt-2 inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-orange-700 hover:bg-orange-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500">{descriptionExpanded ? 'Thu gọn' : 'Xem thêm'}</button>}
              </div>
            <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-medium text-slate-500">Chi tiết đào tạo</p><h3 className="mt-1 flex items-center gap-2 text-lg font-bold text-slate-900"><BookOpen size={18} className="text-orange-600"/>Môn học trong khung</h3></div><span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600">{visibleCourses.length} môn</span></div>
            <div className={`${educationTableScrollClass} rounded-2xl border border-slate-200`} role="region" tabIndex={0} aria-label="Môn học trong khung chương trình">
              <table className={`${educationTableClass} min-w-[1040px] table-fixed`}>
                <caption className="sr-only">Danh sách môn học trong khung chương trình</caption>
                <colgroup><col className="w-[12%]" /><col className="w-[34%]" /><col className="w-[11%]" /><col className="w-[8%]" /><col className="w-[13%]" /><col className="w-[22%]" /></colgroup>
                <thead className={educationTableHeadClass}>
                  <tr className="border-b border-slate-200">
                    {[
                      "Mã môn",
                      "Tên môn",
                      "Kỳ",
                      "Tín chỉ",
                      "Loại",
                      "Tiên quyết",
                    ].map((h) => (
                      <th key={h} scope="col" className={`${educationTableHeaderCellClass} align-middle ${h === 'Kỳ' || h === 'Tín chỉ' ? 'text-center' : 'text-left'}`}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(['COURSE', 'ELECTIVE_SLOT'] as const).map(kind => {
                    const courses = visibleCourses.filter(course => course.entryKind === kind);
                    const label = curriculumEntryKindLabel(kind);
                    if (!courses.length) return null;
                    return <React.Fragment key={kind}>
                      <tr className="bg-slate-100">
                        <th colSpan={6} scope="rowgroup" className={`${educationTableHeaderCellClass} text-left text-sm text-slate-700`}>
                          {label} ({courses.length})
                        </th>
                      </tr>
                      {courses.map(course => (
                        <tr key={course.id} className={educationTableRowClass}>
                          <td className={`${educationTableCellClass} break-words align-top font-medium text-slate-800`}><span className={educationTableCodeClass}>{course.courseCode}</span></td>
                          <td className={`${educationTableCellClass} break-words align-top text-slate-700`}>{course.name}</td>
                          <td className={`${educationTableCellClass} text-center align-top tabular-nums text-slate-700`}>{course.semester}</td>
                          <td className={`${educationTableCellClass} text-center align-top tabular-nums text-slate-700`}>{course.credits ?? '—'}</td>
                          <td className={`${educationTableCellClass} break-words align-top text-xs text-slate-600`}>{label}</td>
                          <td className={`${educationTableCellClass} break-words align-top text-slate-600`}>{prerequisiteByCourse.get(course.courseId) || course.prerequisiteText || '—'}</td>
                        </tr>
                      ))}
                    </React.Fragment>;
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-medium text-slate-500">Lựa chọn chuyên sâu</p><h3 className="mt-1 flex items-center gap-2 text-lg font-bold text-slate-900"><Layers3 size={18} className="text-orange-600"/>Chi tiết combo</h3></div><span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600">{detail.combos.length} combo</span></div>
            {!detail.combos.length && <p className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-sm text-slate-500">Khung này chưa có combo.</p>}
            {groupCurriculumCombos(detail.combos).map(group => (
              <div key={group.prefix} className="space-y-3">
                <h4 className="text-sm font-semibold text-slate-700">{group.label}</h4>
                {group.items.map((combo) => (
                  <section key={combo.id} className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-slate-50/50 p-3 sm:p-4 xl:p-5">
                    <h5 className="break-words text-sm font-semibold leading-6 text-slate-900">
                  {combo.code} — {combo.name}
                    </h5>
                <p className="whitespace-pre-line break-words text-sm leading-6 text-slate-600">{combo.note}</p>
                <div className={`${educationTableScrollClass} rounded-2xl border border-slate-200 bg-white`} role="region" tabIndex={0} aria-label={`Môn học của combo ${combo.code}`}>
                  <table className={`${educationTableClass} min-w-[1040px] table-fixed`}>
                    <caption className="sr-only">Danh sách môn học của combo {combo.code}</caption>
                    <colgroup><col className="w-[12%]" /><col className="w-[34%]" /><col className="w-[11%]" /><col className="w-[8%]" /><col className="w-[35%]" /></colgroup>
                    <thead className={educationTableHeadClass}>
                      <tr className="border-b border-slate-200">
                        {[
                          "Mã môn",
                          "Tên môn",
                          "Kỳ",
                          "Tín chỉ",
                          "Tiên quyết",
                        ].map((h) => (
                          <th scope="col" className={`${educationTableHeaderCellClass} align-middle ${h === 'Kỳ' || h === 'Tín chỉ' ? 'text-center' : 'text-left'}`} key={h}>
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {combo.courses.map((c) => (
                        <tr className={educationTableRowClass} key={c.id}>
                          <td className={`${educationTableCellClass} break-words align-top font-medium text-slate-800`}><span className={educationTableCodeClass}>{c.courseCode}</span></td>
                          <td className={`${educationTableCellClass} break-words align-top text-slate-700`}>{c.name}</td>
                          <td className={`${educationTableCellClass} text-center align-top tabular-nums text-slate-700`}>{c.semester}</td>
                          <td className={`${educationTableCellClass} text-center align-top tabular-nums text-slate-700`}>{c.credits ?? "—"}</td>
                          <td className={`${educationTableCellClass} whitespace-pre-line break-words align-top text-slate-600`}>{c.prerequisiteText || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                  </section>
                ))}
              </div>
            ))}
            </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
};
export default EducationCurriculumPlan;
