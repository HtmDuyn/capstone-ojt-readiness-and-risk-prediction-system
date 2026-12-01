import { useEffect, useMemo, useState, type ReactNode } from "react";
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
  UserPlus,
  Users,
} from "lucide-react";
import { PageBanner } from "@/components/common/PageBanner";
import { Field, Notice, Pager, errorMessage } from "@/components/qhdn/QhdnUi";
import {
  AcademicPeriodFilter,
  WorkflowModal,
  workflowInput,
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
} from "@/services/qhdnService";
import { loadAllPages } from "@/utils/shared/loadAllPages";
import { emailDeliveryMessage } from '@/utils/shared/emailDelivery';
import { positionTotals } from "@/utils/qhdn/qhdnEnterprise";
import type {
  CompanyListItem,
  PositionListItem,
} from "@/types/qhdn/qhdnTypes";
import { useQhdnAcademicPeriods } from "@/hooks/qhdn/useQhdnAcademicPeriods";
import { linkedOjtSemesterId } from "@/utils/qhdn/qhdnAcademicPeriods";
import { useQhdnCacheRefresh } from '@/hooks/qhdn/useQhdnCacheRefresh';

const cell = "px-5 py-4 align-middle sm:px-6";
const filterInput = workflowInput + " h-11 min-w-0 truncate";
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
        <p className="text-xs font-semibold text-slate-500">{label}</p>
        <span className="rounded-xl border border-orange-100 bg-orange-50 p-2 text-orange-600">
          {icon}
        </span>
      </div>
      <p className="mt-3 text-3xl font-bold text-slate-900">{value}</p>
      <p className="mt-2 text-xs text-slate-500">{hint}</p>
    </>
  );
  const classes =
    "rounded-2xl border border-slate-100 bg-white p-5 text-left shadow-sm";
  return onClick ? (
    <button
      className={
        classes + " transition hover:border-orange-300 hover:shadow-md"
      }
      onClick={onClick}
    >
      {content}
    </button>
  ) : (
    <div className={classes}>{content}</div>
  );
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
    [positionsError, setPositionsError] = useState(""),
    [message, setMessage] = useState("");
  const [revision, setRevision] = useState(0);
  useQhdnCacheRefresh(['/companies:','/positions:'],()=>setRevision(value=>value+1),300);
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

  const submitAccess = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!accessTask || accessBusy) return;
    setAccessBusy(true);
    setAccessError('');
    try {
      await setCompanyAccess(accessTask.company.id, accessTask.status);
      setMessage(`${accessTask.status === 'INACTIVE' ? 'Đã khóa' : 'Đã mở khóa'} tài khoản doanh nghiệp ${accessTask.company.name}.`);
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
    setLoading(true);
    setError("");
    Promise.resolve().then(() => loadAllPages(
      page => listCompanies({ page, limit: 100 }, signal).then(response => response.data), signal,
    ))
      .then((c) => {
        if (!signal.aborted) {
          setCompanies(c);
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
  }, [revision]);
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
      }, signal).then(response => response.data), signal,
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
  });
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
    <div className="space-y-5 pb-10">

      <PageBanner variant="qhdn"
        title="Doanh nghiệp & Tuyển dụng"
        description="Theo dõi đối tác, vị trí tuyển dụng và chỉ tiêu tiếp nhận sinh viên trong một nơi."
        badge="Phòng QHDN"
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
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
          hint={`${totals.count} vị trí · Theo học kỳ đang chọn`}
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
      {message && <Notice>{message}</Notice>}
      {catalog.error && <Notice>{catalog.error}</Notice>}
      {!catalog.loading && catalog.selectedPeriod && !semester && (
        <Notice>Học kỳ chính này chưa liên kết kỳ OJT. Danh mục doanh nghiệp vẫn được giữ; chưa có chỉ tiêu OJT theo kỳ để hiển thị.</Notice>
      )}
      {error && <Notice>{error}</Notice>}
      <section className="overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm">
          <div className="space-y-5 border-b border-slate-100 p-5 sm:p-6">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div className="min-w-0">
                <h2 className="flex flex-wrap items-center gap-2 text-lg font-bold text-slate-900">
                  Danh sách doanh nghiệp liên kết
                  <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-lg bg-slate-100 px-2 text-xs text-slate-500">
                    {filtered.length}
                  </span>
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Chọn doanh nghiệp để xem thông tin liên hệ, vị trí và nhu cầu
                  tiếp nhận.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 xl:shrink-0">
                <button type="button" className={workflowSecondary + " h-11 flex-1 whitespace-nowrap sm:flex-none"} onClick={() => setImporting('file')}>
                  <FileSpreadsheet size={17} />Import danh sách doanh nghiệp
                </button>
                <button
                  type="button"
                  className={workflowPrimary + " h-11 flex-1 whitespace-nowrap sm:flex-none"}
                  onClick={() => setImporting('manual')}
                >
                  <UserPlus size={17} />
                  Tạo tài khoản doanh nghiệp
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-7">
              <div className="min-w-0 sm:col-span-2">
                <Field label="Tìm doanh nghiệp">
                  <div className="relative">
                    <Search
                      size={17}
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      aria-label="Tìm doanh nghiệp"
                      className={filterInput + " pl-10"}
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
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-500">
              <span>
                <strong className="font-semibold text-slate-600">
                  Phạm vi chỉ tiêu:
                </strong>{" "}
                {scope}. Chỗ còn nhận chỉ tính vị trí đang mở.
              </span>
              {(search || status || companyType || recruiting) && (
                <button
                  className="flex items-center gap-1 font-semibold text-orange-600"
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
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1360px] table-fixed text-left text-sm">
              <colgroup>
                <col className="w-16" />
                <col className="w-[18%]" />
                <col className="w-[16%]" />
                <col className="w-[13%]" />
                <col className="w-[14%]" />
                <col className="w-[12%]" />
                <col className="w-[11%]" />
                <col />
              </colgroup>
              <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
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
                    <th scope="col" className={'whitespace-nowrap px-5 py-4 font-bold last:text-right sm:px-6 ' + (index === 0 || h === 'Phân loại doanh nghiệp' ? 'text-center' : '')} key={h}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!loading &&
                  !error &&
                  filtered
                    .slice((currentPage - 1) * 10, currentPage * 10)
                    .map((c, index) => {
                      const roles = grouped.get(c.id) || [],
                        total = positionTotals(roles);
                      return (
                        <tr
                          key={c.id}
                          className="transition hover:bg-orange-50/30"
                        >
                          <td className={cell + " text-center tabular-nums text-slate-500"}>{(currentPage - 1) * 10 + index + 1}</td>
                          <td className={cell}>
                            <div className="min-w-0">
                              <button
                                className="block max-w-full truncate text-left font-bold text-slate-800 hover:text-orange-600"
                                title={c.name}
                                disabled={positionsLoading}
                                onClick={() =>
                                  setSelected({ company: c, tab: "overview" })
                                }
                              >
                                {c.name}
                              </button>
                              <p className="mt-1 truncate text-xs text-slate-500" title={`${c.code} · ${c.industry || "Chưa có lĩnh vực"}`}>
                                {c.code} · {c.industry || "Chưa có lĩnh vực"}
                              </p>
                            </div>
                          </td>
                          <td className={cell + " text-center"}>
                            <EnterpriseClassification isPriorityPartner={c.isPriorityPartner} />
                          </td>
                          <td className={cell}>
                            <p className="truncate font-medium text-slate-700" title={c.contactPersonName || undefined}>
                              {c.contactPersonName || "Chưa có người liên hệ"}
                            </p>
                            <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                              <Mail size={12} className="shrink-0" />
                              <span className="truncate" title={c.contactEmail || undefined}>{c.contactEmail || "Chưa có email"}</span>
                            </p>
                          </td>
                          <td className={cell}>
                            {ready ? (
                              <button
                                className="block w-full min-w-0 text-left hover:text-orange-700"
                                onClick={() =>
                                  setSelected({ company: c, tab: "positions" })
                                }
                              >
                                <span className="font-semibold text-slate-800">
                                  {total.count} vị trí{" "}
                                  <span className="ml-1 text-xs font-normal text-slate-500">
                                    · {total.open} mở
                                  </span>
                                </span>
                                <p
                                  className="mt-1 truncate text-xs text-slate-500"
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
                              <span className="text-slate-400">
                                {positionsLoading
                                  ? "Đang tải…"
                                  : "Chưa tải được"}
                              </span>
                            )}
                          </td>
                          <td className={cell}>
                            {ready ? (
                              <>
                                <p className="font-bold text-slate-800">
                                  {total.capacity}{" "}
                                  <span className="text-xs font-normal text-slate-500">
                                    sinh viên
                                  </span>
                                </p>
                                <p
                                  className={`mt-1 text-xs font-medium ${c.status === "ACTIVE" && total.available > 0 ? "text-emerald-700" : "text-slate-500"}`}
                                >
                                  {c.status === "ACTIVE"
                                    ? `Còn nhận ${total.available} chỗ`
                                    : "Tạm ngừng tiếp nhận"}
                                </p>
                              </>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className={cell}>
                            <EnterpriseStatus status={c.status} />
                          </td>
                          <td className={cell + " text-right"}>
                            <div className="flex items-center justify-end gap-1.5">
                            <button
                              className={
                                workflowSecondary + " !h-9 !w-9 !rounded-lg !p-0"
                              }
                              aria-label={"Xem chi tiết doanh nghiệp " + c.name}
                              title="Xem chi tiết doanh nghiệp"
                              disabled={positionsLoading}
                              onClick={() =>
                                setSelected({ company: c, tab: "overview" })
                              }
                            >
                              <Eye size={17} />
                            </button>
                            <button
                              type="button"
                              className={workflowSecondary + ' !h-9 !w-9 !shrink-0 !rounded-lg !p-0 ' + (c.status === 'ACTIVE'
                                ? '!border-rose-200 !text-rose-600 hover:!bg-rose-50'
                                : '!border-emerald-200 !text-emerald-700 hover:!bg-emerald-50')}
                              title={c.status === 'ACTIVE' ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
                              aria-label={(c.status === 'ACTIVE' ? 'Khóa tài khoản ' : 'Mở khóa tài khoản ') + c.name}
                              onClick={() => {
                                setAccessTask({ company: c, status: c.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' });
                                setAccessError('');
                                setMessage('');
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
            <div className="flex flex-col items-center gap-3 p-12 text-center text-sm text-slate-500">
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
          <div className="border-t border-slate-100 bg-slate-50/50 px-5 py-4 sm:px-6">
            <Pager
              page={currentPage}
              total={filtered.length}
              limit={10}
              busy={loading}
              onChange={setPage}
            />
          </div>
      </section>
      {accessTask && (
        <WorkflowModal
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
                className={workflowPrimary + (accessTask.status === 'INACTIVE' ? ' !bg-rose-600 hover:!bg-rose-700' : ' !bg-emerald-600 hover:!bg-emerald-700')}>
                {accessTask.status === 'INACTIVE' ? <LockKeyhole size={16} /> : <UnlockKeyhole size={16} />}
                {accessBusy ? 'Đang cập nhật…' : accessTask.status === 'INACTIVE' ? 'Xác nhận khóa' : 'Xác nhận mở khóa'}
              </button>
            </div>
          </form>
        </WorkflowModal>
      )}
      {selected && (
        <EnterpriseDetailsModal
          company={selected.company}
          positions={grouped.get(selected.company.id) || []}
          positionsError={positionsError}
          scope={scope}
          initialTab={selected.tab}
          onClose={() => setSelected(null)}
          onUpdated={() => {
            setRevision((v) => v + 1);
            setMessage("Đã cập nhật thông tin doanh nghiệp.");
          }}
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
            setRevision((v) => v + 1);
            setMessage(
              'Đã tạo tài khoản doanh nghiệp. ' + emailDeliveryMessage(result.emailDelivery),
            );
          }}
        />
      )}

    </div>
  );
}
