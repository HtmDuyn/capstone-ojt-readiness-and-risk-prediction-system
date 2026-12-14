import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowUpRight,
  BriefcaseBusiness,
  Building2,
  Eye,
  Filter,
  Mail,
  LockKeyhole,
  UnlockKeyhole,
  Search,
  FileSpreadsheet,
  Tags,
  UserPlus,
  Users,
} from "lucide-react";
import { QhdnPageHeader } from "@/components/qhdn/QhdnPageHeader";
import { Field, Notice, Pager, errorMessage } from "@/components/qhdn/QhdnUi";
import {
  AcademicPeriodFilter,
  WorkflowModal,
  workflowPrimary,
  workflowSecondary,
} from "@/components/qhdn/StudentWorkflowUi";
import {
  EnterpriseClassification,
  EnterpriseDetailsModal,
  EnterpriseStatus,
} from "@/components/qhdn/EnterpriseDetailsModal";
import { QhdnEnterpriseImportModal } from "@/components/qhdn/import/QhdnEnterpriseImportModal";
import {
  listCompanies,
  listPositions,
  setCompanyAccess,
  setCompanyClassification,
} from "@/services/qhdnService";
import { loadAllPages } from "@/utils/shared/loadAllPages";
import { emailDeliveryMessage } from '@/utils/shared/emailDelivery';
import { notifyQhdn } from '@/utils/qhdn/qhdnToast';
import { positionTotals } from "@/utils/qhdn/qhdnEnterprise";
import type {
  CompanyListItem,
  PositionListItem,
} from "@/types/qhdn/qhdnTypes";
import { useQhdnAcademicPeriods } from "@/hooks/qhdn/useQhdnAcademicPeriods";
import { linkedOjtSemesterId } from "@/utils/qhdn/qhdnAcademicPeriods";
import { useQhdnCacheRefresh } from '@/hooks/qhdn/useQhdnCacheRefresh';
import { subscribeVisibleRefresh } from '@/utils/shared/visibleRefresh';

const cell = "px-3 py-3 align-middle xl:px-4";
const filterInput = "qhdn-page-field truncate";
const companyActivityTime = (company: CompanyListItem) => Date.parse(company.latestActivityAt ?? company.createdAt ?? '') || 0;
function StatCard({
  label,
  value,
  icon,
  hint,
  onClick,
}: {
  label: string;
  value: number | string;
  icon: ReactNode;
  hint: string;
  onClick?: () => void;
}) {
  const content = (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="qhdn-page-stat-label">{label}</p>
        <span className="shrink-0 text-[var(--ojt-accent)]">
          {icon}
        </span>
      </div>
      <p className="mt-2"><strong>{value}</strong></p>
      <p className="qhdn-page-stat-detail mt-1">{hint}</p>
    </>
  );
  const classes =
    "qhdn-page-panel qhdn-page-stat";
  return onClick ? (
    <button
      type="button"
      className={classes}
      onClick={onClick}
    >
      {content}
    </button>
  ) : (
    <div className={classes}>{content}</div>
  );
}

function CompanyClassificationDialog({ company, onClose, onSaved }: {
  company: CompanyListItem;
  onClose: () => void;
  onSaved: (classification: Pick<CompanyListItem, 'id' | 'isPriorityPartner'>) => void;
}) {
  const [isPriorityPartner, setIsPriorityPartner] = useState(company.isPriorityPartner);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const changed = isPriorityPartner !== company.isPriorityPartner;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || !changed) return;
    setBusy(true);
    setError('');
    try {
      onSaved(await setCompanyClassification(company.id, isPriorityPartner));
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return <WorkflowModal appearance="enterprise"
    title="Phân loại lại doanh nghiệp"
    subtitle={`${company.name} · ${company.code}`}
    busy={busy}
    onClose={onClose}
  >
    <form className="space-y-4" onSubmit={submit}>
      <Field label="Phân loại doanh nghiệp">
        <select className="qhdn-page-field" value={isPriorityPartner ? 'PRIORITY' : 'STANDARD'} disabled={busy}
          onChange={event => setIsPriorityPartner(event.target.value === 'PRIORITY')}>
          <option value="PRIORITY">Ưu tiên</option>
          <option value="STANDARD">Tiêu chuẩn</option>
        </select>
      </Field>
      {error && <p role="alert" className="text-sm text-[var(--ojt-danger)]">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={workflowSecondary} disabled={busy} onClick={onClose}>Hủy</button>
        <button type="submit" className={workflowPrimary} disabled={busy || !changed}>
          {busy ? 'Đang lưu…' : 'Lưu phân loại'}
        </button>
      </div>
    </form>
  </WorkflowModal>;
}

export default function QhdnEnterpriseManagement() {
  const catalog = useQhdnAcademicPeriods("", true, true);
  const { periods, semesterId: semester } = catalog;
  const scopeOjtIds = useMemo(() => new Set(catalog.filteredPeriods
    .map(linkedOjtSemesterId).filter((id): id is number => id !== null)), [catalog.filteredPeriods]);
  const [companies, setCompanies] = useState<CompanyListItem[]>([]),
    [positionCatalog, setPositions] = useState<PositionListItem[]>([]);
  const positions = useMemo(() => catalog.allPeriods
    ? positionCatalog.filter(position => scopeOjtIds.has(position.ojtSemesterId)) : positionCatalog,
    [catalog.allPeriods, positionCatalog, scopeOjtIds]);
  const loadPositions = !catalog.loading && (catalog.allPeriods ? scopeOjtIds.size > 0 : !!semester);
  const [loading, setLoading] = useState(true),
    [positionsLoading, setPositionsLoading] = useState(true);
  const [error, setError] = useState(""),
    [positionsError, setPositionsError] = useState("");
  const [revision, setRevision] = useState(0);
  const [activityRevision, setActivityRevision] = useState(0);
  useQhdnCacheRefresh(['/companies:','/positions:'],()=>setRevision(value=>value+1),300);
  useEffect(() => subscribeVisibleRefresh(() => setActivityRevision(value => value + 1), { interval: 30_000 }), []);
  const activityAcademicPeriodId = catalog.selectedPeriod?.id;
  const activityAcademicYearId = catalog.yearId ? Number(catalog.yearId) : undefined;
  const [search, setSearch] = useState(""),
    [status, setStatus] = useState(""),
    [companyType, setCompanyType] = useState(""),
    [recruiting, setRecruiting] = useState(""),
    [page, setPage] = useState(1);
  const [selected, setSelected] = useState<{
    company: CompanyListItem;
    tab: "overview" | "positions";
  } | null>(null);
  const [importing, setImporting] = useState<'manual' | 'file' | null>(null);
  const [accessTask, setAccessTask] = useState<{ company: CompanyListItem; status: 'ACTIVE' | 'INACTIVE' } | null>(null);
  const [accessBusy, setAccessBusy] = useState(false);
  const [accessError, setAccessError] = useState('');
  const [classificationTarget, setClassificationTarget] = useState<CompanyListItem | null>(null);

  const submitAccess = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!accessTask || accessBusy) return;
    setAccessBusy(true);
    setAccessError('');
    try {
      await setCompanyAccess(accessTask.company.id, accessTask.status);
      notifyQhdn(`${accessTask.status === 'INACTIVE' ? 'Đã khóa' : 'Đã mở khóa'} tài khoản doanh nghiệp ${accessTask.company.name}.`);
      setAccessTask(null);
      setRevision(value => value + 1);
    } catch (error) {
      setAccessError(errorMessage(error));
    } finally {
      setAccessBusy(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.resolve().then(() => loadAllPages(
      page => listCompanies({ page, limit: 100, activityAcademicPeriodId, activityAcademicYearId }, signal).then(response => response.data), signal,
    ))
      .then((c) => {
        if (!signal.aborted) {
          setCompanies(c);
          setError("");
        }
      })
      .catch((e) => {
        if (!signal.aborted) {
          setError(errorMessage(e));
          setCompanies([]);
        }
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [revision, activityRevision, activityAcademicPeriodId, activityAcademicYearId]);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setPositions([]);
    setPositionsLoading(true);
    setPositionsError("");
    if (!loadPositions) {
      setPositionsLoading(catalog.loading);
      return;
    }
    // Tải chung vị trí cho toàn bảng, không gọi lặp theo từng doanh nghiệp.
    Promise.resolve().then(() => loadAllPages(page =>
      listPositions({
        page,
        limit: 100,
        ...(semester ? { ojtSemesterId: Number(semester) } : {}),
      }, signal, 0).then(response => response.data), signal,
    ))
      .then(items => { if (!signal.aborted) setPositions(items); })
      .catch((e) => {
        if (!signal.aborted) setPositionsError(errorMessage(e));
      })
      .finally(() => {
        if (!signal.aborted) setPositionsLoading(false);
      });
    return () => controller.abort();
  }, [revision, semester, catalog.loading, loadPositions]);
  useEffect(() => setPage(1), [search, status, companyType, recruiting, catalog.periodId, catalog.yearId]);
  const scope = catalog.selectedPeriod?.name ||
    (catalog.yearId ? "Năm học " + catalog.years.find((y) => String(y.id) === catalog.yearId)?.code : "Tất cả học kỳ chính");
  const grouped = useMemo(() => {
    const map = new Map<number, PositionListItem[]>();
    positions.forEach((p) => {
      const id = p.companyId ?? p.company?.id;
      if (id) map.set(id, [...(map.get(id) || []), p]);
    });
    return map;
  }, [positions]);
  const filtered = companies.filter((c) => {
    const roles = grouped.get(c.id) || [],
      totals = positionTotals(roles),
      hasSlots = c.status === "ACTIVE" && totals.available > 0;
    return (
      (!status || c.status === status) &&
      (!companyType || companyType === (c.isPriorityPartner ? "PRIORITY" : "STANDARD")) &&
      (positionsLoading ||
        !!positionsError ||
        !recruiting ||
        (recruiting === "AVAILABLE" ? hasSlots : !hasSlots)) &&
      [c.name, c.code, c.industry, c.contactPersonName, c.contactEmail].some(
        (v) =>
          String(v || "")
            .toLocaleLowerCase("vi")
            .includes(search.trim().toLocaleLowerCase("vi")),
      )
    );
  }).sort((a, b) => companyActivityTime(b) - companyActivityTime(a) || b.id - a.id);
  const firstCompanyId = filtered[0]?.id;
  useEffect(() => setPage(1), [firstCompanyId]);
  const currentPage = Math.min(
    page,
    Math.max(1, Math.ceil(filtered.length / 10)),
  );
  const totals = positionTotals(positions),
    ready = !positionsLoading && !positionsError,
    metricsReady = ready && !loading && !error;
  const reset = () => {
    setSearch("");
    setStatus("");
    setCompanyType("");
    setRecruiting("");
  };
  return (
    <div className="qhdn-page qhdn-page--warm">

      <QhdnPageHeader
        title="Doanh nghiệp & Tuyển dụng"
        description="Theo dõi đối tác, vị trí tuyển dụng và chỉ tiêu tiếp nhận sinh viên trong một nơi."
      />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          label="Doanh nghiệp liên kết"
          value={loading || error ? "—" : companies.length}
          icon={<Building2 size={20} />}
          hint="Toàn bộ đối tác trong hệ thống"
          onClick={reset}
        />
        <StatCard
          label="Đang tuyển dụng"
          value={
            metricsReady
              ? companies.filter(
                  (c) =>
                    c.status === "ACTIVE" &&
                    positionTotals(grouped.get(c.id) || []).available > 0,
                ).length
              : "—"
          }
          icon={<BriefcaseBusiness size={20} />}
          hint="Đối tác đang hợp tác còn slot tiếp nhận"
          onClick={() => {
            reset();
            setStatus("ACTIVE");
            setRecruiting("AVAILABLE");
          }}
        />
        <StatCard
          label="Tổng chỉ tiêu"
          value={metricsReady ? totals.capacity : "—"}
          icon={<Users size={20} />}
          hint={`${totals.count} vị trí trong học kỳ đang chọn`}
        />
        <StatCard
          label="Chỗ còn nhận"
          value={
            metricsReady
              ? positions
                  .filter((p) =>
                    companies.some(
                      (c) =>
                        c.id === (p.companyId ?? p.company?.id) &&
                        c.status === "ACTIVE",
                    ),
                  )
                  .reduce(
                    (n, p) => n + (p.status === "OPEN" ? p.remainingSlots : 0),
                    0,
                  )
              : "—"
          }
          icon={<ArrowUpRight size={20} />}
          hint="Vị trí mở tại doanh nghiệp đang hợp tác"
          onClick={() => {
            reset();
            setStatus("ACTIVE");
            setRecruiting("AVAILABLE");
          }}
        />
      </div>
      {catalog.error && <Notice>{catalog.error}</Notice>}
      {!catalog.loading && catalog.selectedPeriod && !semester && (
        <Notice>Học kỳ chính này chưa liên kết kỳ OJT. Danh mục doanh nghiệp vẫn được giữ; chưa có chỉ tiêu OJT theo kỳ để hiển thị.</Notice>
      )}
      {error && <Notice>{error}</Notice>}
      <section className="qhdn-page-panel">
            <div className="qhdn-page-section-heading">
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-[var(--ojt-ink)]">
                  Danh sách doanh nghiệp liên kết
                </h2>
                <p className="mt-1 text-sm text-[var(--ojt-muted)]">
                  Chọn doanh nghiệp để xem thông tin liên hệ, vị trí và nhu cầu
                  tiếp nhận.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 xl:shrink-0">
                <button type="button" className="qhdn-page-button whitespace-nowrap" onClick={() => setImporting('file')}>
                  <FileSpreadsheet size={17} aria-hidden="true" />Nhập danh sách
                </button>
                <button
                  type="button"
                  className="qhdn-page-button qhdn-page-primary whitespace-nowrap"
                  onClick={() => setImporting('manual')}
                >
                  <UserPlus size={17} />
                  Tạo tài khoản
                </button>
              </div>
            </div>
          <div className="qhdn-page-toolbar space-y-3">
            <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-7">
              <div className="min-w-0 sm:col-span-2">
                <Field label="Tìm doanh nghiệp">
                  <div className="relative">
                    <Search
                      size={17}
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ojt-muted)]"
                    />
                    <input
                      aria-label="Tìm doanh nghiệp"
                      className={filterInput + " qhdn-page-search"}
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Tên, mã, lĩnh vực hoặc email…"
                    />
                  </div>
                </Field>
              </div>
              <AcademicPeriodFilter selection={catalog} layout="grid" controlClassName={filterInput} />
              <Field label="Loại doanh nghiệp">
                <select
                  aria-label="Loại doanh nghiệp"
                  className={filterInput}
                  value={companyType}
                  onChange={(e) => setCompanyType(e.target.value)}
                >
                  <option value="">Tất cả loại</option>
                  <option value="PRIORITY">Ưu tiên</option>
                  <option value="STANDARD">Tiêu chuẩn</option>
                </select>
              </Field>
              <Field label="Trạng thái hợp tác">
                <select
                  aria-label="Trạng thái hợp tác"
                  className={filterInput}
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="">Tất cả trạng thái</option>
                  <option value="ACTIVE">Đang hợp tác</option>
                  <option value="INACTIVE">Đã vô hiệu hóa</option>
                </select>
              </Field>
              <Field label="Trạng thái slot">
                <select
                  aria-label="Trạng thái slot"
                  className={filterInput}
                  value={recruiting}
                  disabled={!ready}
                  onChange={(e) => setRecruiting(e.target.value)}
                >
                  <option value="">Tất cả trạng thái</option>
                  <option value="AVAILABLE">Còn slot</option>
                  <option value="FULL">Hết slot</option>
                </select>
              </Field>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ojt-line)] pt-3 text-xs leading-5 text-[var(--ojt-muted)]">
              <span>
                <strong className="font-semibold text-[var(--ojt-muted)]">
                  Phạm vi chỉ tiêu:
                </strong>{" "}
                {scope}. Chỗ còn nhận chỉ tính vị trí đang mở.
              </span>
              {(search || status || companyType || recruiting) && (
                <button
                  className="flex items-center gap-1 font-semibold text-[var(--ojt-accent)]"
                  onClick={reset}
                >
                  <Filter size={14} />
                  Đặt lại bộ lọc
                </button>
              )}
            </div>
            {positionsError && (
              <Notice>
                Không tải được chỉ tiêu: {positionsError}
              </Notice>
            )}
          </div>
          <div role="region" tabIndex={0} aria-label="Bảng danh sách doanh nghiệp" className="qhdn-page-table-region">
            <table role="table" className="qhdn-page-partner-table w-full min-w-[1120px] table-fixed text-left text-sm">
              <colgroup>
                <col className="w-12" />
                <col className="w-[18%]" />
                <col className="w-[14%]" />
                <col className="w-[13%]" />
                <col className="w-[14%]" />
                <col className="w-[12%]" />
                <col className="w-[10%]" />
                <col className="w-40" />
              </colgroup>
              <thead role="rowgroup" className="border-b border-[var(--ojt-line)] text-xs">
                <tr role="row">
                  {[
                    "STT",
                    "Doanh nghiệp",
                    "Phân loại doanh nghiệp",
                    "Liên hệ",
                    "Vị trí tuyển dụng",
                    "Chỉ tiêu tiếp nhận",
                    "Trạng thái",
                    "Thao tác",
                  ].map((h, index) => (
                    <th role="columnheader" scope="col" className={'px-3 py-3 font-semibold xl:px-4 ' + (index === 0 || h === 'Phân loại doanh nghiệp' || h === 'Thao tác' ? 'text-center' : '')} key={h}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody role="rowgroup" className="divide-y divide-[var(--ojt-line)]">
                {!loading &&
                  !error &&
                  filtered
                    .slice((currentPage - 1) * 10, currentPage * 10)
                    .map((c, index) => {
                      const roles = grouped.get(c.id) || [],
                        total = positionTotals(roles);
                      return (
                        <tr
                          role="row"
                          key={c.id}
                          className="transition hover:bg-[var(--qhdn-panel-tint)]"
                        >
                          <td role="cell" className={cell + " text-center tabular-nums text-[var(--ojt-muted)]"}>{(currentPage - 1) * 10 + index + 1}</td>
                          <td role="cell" className={cell}>
                            <div className="min-w-0">
                              <button
                                className="block max-w-full truncate text-left font-bold text-[var(--ojt-ink)] hover:text-[var(--ojt-accent)]"
                                title={c.name}
                                onClick={() =>
                                  setSelected({ company: c, tab: "overview" })
                                }
                              >
                                {c.name}
                              </button>
                              <p className="mt-1 truncate text-xs text-[var(--ojt-muted)]" title={`${c.code}, ${c.industry || "Chưa có lĩnh vực"}`}>
                                {c.code}, {c.industry || "Chưa có lĩnh vực"}
                              </p>
                            </div>
                          </td>
                          <td role="cell" data-label="Phân loại" className={cell + " text-center"}>
                            <EnterpriseClassification isPriorityPartner={c.isPriorityPartner} />
                          </td>
                          <td role="cell" data-label="Liên hệ" className={cell}>
                            <p className="truncate font-medium text-[var(--ojt-muted)]" title={c.contactPersonName || undefined}>
                              {c.contactPersonName || "Chưa có người liên hệ"}
                            </p>
                            <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--ojt-muted)]">
                              <Mail size={12} className="shrink-0" />
                              <span className="truncate" title={c.contactEmail || undefined}>{c.contactEmail || "Chưa có email"}</span>
                            </p>
                          </td>
                          <td role="cell" data-label="Vị trí tuyển dụng" className={cell}>
                            {ready ? (
                              <button
                                className="block w-full min-w-0 text-left hover:text-[var(--ojt-accent)]"
                                onClick={() =>
                                  setSelected({ company: c, tab: "positions" })
                                }
                              >
                                <span className="font-semibold text-[var(--ojt-ink)]">
                                  {total.count} vị trí{" "}
                                  <span className="ml-1 text-xs font-normal text-[var(--ojt-muted)]">
                                    ({total.open} đang mở)
                                  </span>
                                </span>
                                <p
                                  className="mt-1 truncate text-xs text-[var(--ojt-muted)]"
                                  title={roles.map((p) => p.title).join(", ")}
                                >
                                  {roles
                                    .slice(0, 2)
                                    .map((p) => p.title)
                                    .join(", ") || "Chưa có vị trí tuyển dụng"}
                                  {roles.length > 2
                                    ? ` +${roles.length - 2}`
                                    : ""}
                                </p>
                              </button>
                            ) : (
                              <span className="text-[var(--ojt-muted)]">
                                {positionsLoading
                                  ? "Đang tải…"
                                  : "Chưa tải được"}
                              </span>
                            )}
                          </td>
                          <td role="cell" data-label="Chỉ tiêu tiếp nhận" className={cell}>
                            {ready ? (
                              <>
                                <p className="font-bold text-[var(--ojt-ink)]">
                                  {total.capacity}{" "}
                                  <span className="text-xs font-normal text-[var(--ojt-muted)]">
                                    sinh viên
                                  </span>
                                </p>
                                <p
                                  className={`mt-1 text-xs font-medium ${c.status === "ACTIVE" && total.available > 0 ? "text-[var(--qhdn-page-success)]" : "text-[var(--ojt-muted)]"}`}
                                >
                                  {c.status === "ACTIVE"
                                    ? `Còn nhận ${total.available} chỗ`
                                    : "Tạm ngừng tiếp nhận"}
                                </p>
                              </>
                            ) : (
                              <span className="text-[var(--ojt-muted)]">Chưa có dữ liệu</span>
                            )}
                          </td>
                          <td role="cell" data-label="Trạng thái" className={cell}>
                            <EnterpriseStatus status={c.status} />
                          </td>
                          <td role="cell" data-label="Thao tác" className={cell + " text-center"}>
                            <div className="flex flex-wrap items-center justify-center gap-1">
                            <button
                              className="qhdn-page-button !size-9 !min-h-0 !p-0"
                              aria-label={"Xem chi tiết doanh nghiệp " + c.name}
                              title="Xem chi tiết doanh nghiệp"
                              onClick={() =>
                                setSelected({ company: c, tab: "overview" })
                              }
                            >
                              <Eye size={17} />
                            </button>
                            <button
                              type="button"
                              className="qhdn-page-button !size-9 !min-h-0 !p-0"
                              aria-haspopup="dialog"
                              aria-label={"Phân loại lại doanh nghiệp " + c.name}
                              title="Phân loại lại doanh nghiệp"
                              onClick={() => setClassificationTarget(c)}
                            >
                              <Tags size={16} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className={workflowSecondary + ' !h-9 !w-9 !shrink-0 !rounded-lg !p-0 ' + (c.status === 'ACTIVE'
                                ? '!border-[var(--qhdn-page-danger-line)] !text-[var(--ojt-danger)] hover:!bg-[var(--qhdn-page-danger-tint)]'
                                : '!border-[var(--qhdn-page-success-line)] !text-[var(--qhdn-page-success)] hover:!bg-[var(--qhdn-page-success-tint)]')}
                              title={c.status === 'ACTIVE' ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
                              aria-label={(c.status === 'ACTIVE' ? 'Khóa tài khoản ' : 'Mở khóa tài khoản ') + c.name}
                              onClick={() => {
                                setAccessTask({ company: c, status: c.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' });
                                setAccessError('');
                              }}
                            >
                              {c.status === 'ACTIVE' ? <LockKeyhole size={16} /> : <UnlockKeyhole size={16} />}
                            </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
              </tbody>
            </table>
          </div>
          {(loading || !filtered.length) && (
            <div className="flex flex-col items-center gap-3 p-12 text-center text-sm text-[var(--ojt-muted)]">
              <Building2 size={30} className="text-slate-300" />
              <p>
                {loading
                  ? "Đang tải doanh nghiệp…"
                  : error
                    ? "Không tải được danh sách doanh nghiệp."
                    : "Không có doanh nghiệp phù hợp bộ lọc."}
              </p>
            </div>
          )}
          <div className="border-t border-[var(--ojt-line)] bg-[var(--ojt-paper)] px-5 py-4 sm:px-6">
            <Pager
              page={currentPage}
              total={filtered.length}
              limit={10}
              busy={loading}
              onChange={setPage}
            />
          </div>
      </section>
      {classificationTarget && (
        <CompanyClassificationDialog
          company={classificationTarget}
          onClose={() => setClassificationTarget(null)}
          onSaved={({ id, isPriorityPartner }) => {
            setCompanies(current => current.map(company => company.id === id ? { ...company, isPriorityPartner } : company));
            setClassificationTarget(null);
            setRevision(value => value + 1);
            notifyQhdn(`Đã chuyển ${classificationTarget.name} sang ${isPriorityPartner ? 'Ưu tiên' : 'Tiêu chuẩn'}.`);
          }}
        />
      )}
      {accessTask && (
        <WorkflowModal appearance="enterprise"
          title={accessTask.status === 'INACTIVE' ? 'Khóa tài khoản doanh nghiệp' : 'Mở khóa tài khoản doanh nghiệp'}
          subtitle={`${accessTask.company.name} · ${accessTask.company.code}`}
          busy={accessBusy}
          onClose={() => { if (!accessBusy) setAccessTask(null); }}
        >
          <form className="space-y-5" onSubmit={submitAccess}>
            <Notice>
              {accessTask.status === 'INACTIVE'
                ? 'Tất cả tài khoản thuộc doanh nghiệp sẽ bị chặn đăng nhập và thu hồi phiên truy cập. Thông tin doanh nghiệp, hồ sơ sinh viên và dữ liệu OJT được giữ nguyên. Bạn có thể mở khóa lại sau.'
                : 'Doanh nghiệp được phép truy cập trở lại và cần đăng nhập lại. Tài khoản bị quản trị viên khóa riêng vẫn giữ trạng thái khóa.'}
            </Notice>
            {accessError && <div role="alert"><Notice>{accessError}</Notice></div>}
            <div className="flex justify-end gap-2">
              <button type="button" className={workflowSecondary} disabled={accessBusy} onClick={() => setAccessTask(null)}>Hủy</button>
              <button type="submit" disabled={accessBusy}
                className={workflowPrimary + (accessTask.status === 'INACTIVE' ? ' !bg-[var(--ojt-danger)] hover:!bg-[var(--qhdn-page-danger-hover)]' : ' !bg-[var(--qhdn-page-success)] hover:!bg-[var(--qhdn-page-success-hover)]')}>
                {accessTask.status === 'INACTIVE' ? <LockKeyhole size={16} /> : <UnlockKeyhole size={16} />}
                {accessBusy ? 'Đang cập nhật…' : accessTask.status === 'INACTIVE' ? 'Xác nhận khóa' : 'Xác nhận mở khóa'}
              </button>
            </div>
          </form>
        </WorkflowModal>
      )}
      {selected && (
        <EnterpriseDetailsModal
          key={selected.company.id}
          company={selected.company}
          positions={grouped.get(selected.company.id) || []}
          positionsLoading={positionsLoading}
          positionsError={positionsError}
          scope={scope}
          initialTab={selected.tab}
          onClose={() => setSelected(null)}
        />
      )}
      {importing && (
        <QhdnEnterpriseImportModal
          key={importing}
          isOpen
          mode={importing}
          periods={periods}
          periodsLoading={catalog.loading}
          initialAcademicPeriodId={catalog.selectedPeriod?.kind === "SEMESTER" ? catalog.selectedPeriod.id : undefined}
          onClose={() => setImporting(null)}
          onImported={(result) => {
            setImporting(null);
            reset();
            setPage(1);
            setRevision((v) => v + 1);
            notifyQhdn(
              `Đã tạo ${result.created} tài khoản doanh nghiệp. ${emailDeliveryMessage(result.emailDelivery)}`,
              result.emailDelivery?.status === 'SENT' ? 'success' : 'warning',
            );
          }}
        />
      )}

    </div>
  );
}
