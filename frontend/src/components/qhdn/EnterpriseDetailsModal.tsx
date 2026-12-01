import { useEffect, useState } from "react";
import { Building2, BriefcaseBusiness } from "lucide-react";
import { errorMessage, Notice } from "./QhdnUi";
import { WorkflowModal, workflowPrimary, workflowSecondary } from "./StudentWorkflowUi";

import { positionTotals, recruitmentLabels } from "@/utils/qhdn/qhdnEnterprise";
import { getCompanyProfile } from "@/services/qhdnService";
import type { CompanyListItem, CompanyProfile, PositionListItem } from "@/types/qhdn/qhdnTypes";

export function EnterpriseClassification({ isPriorityPartner }: { isPriorityPartner?: boolean }) {
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${isPriorityPartner
        ? "border-amber-200 bg-amber-50 text-amber-800"
        : "border-slate-200 bg-slate-50 text-slate-600"}`}
    >
      {isPriorityPartner ? "Ưu tiên" : "Tiêu chuẩn"}
    </span>
  );
}

export function EnterpriseStatus({ status }: { status: string }) {
  const tone = ["ACTIVE", "OPEN", "PUBLISHED"].includes(status)
    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
    : status === "PENDING_REVIEW"
      ? "border-amber-200 bg-amber-50 text-amber-800"
      : ["REJECTED", "INACTIVE"].includes(status)
        ? "border-rose-200 bg-rose-50 text-rose-700"
        : "border-slate-200 bg-slate-50 text-slate-600";
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${tone}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {recruitmentLabels[status] || status}
    </span>
  );
}

export function EnterpriseDetailsModal({
  company,
  positions,
  positionsLoading,
  positionsError,
  scope,
  initialTab = "overview",
  onClose,
}: {
  company: CompanyListItem;
  positions: PositionListItem[];
  positionsLoading: boolean;
  positionsError: string;
  scope: string;
  initialTab?: "overview" | "positions";
  onClose: () => void;
}) {
  const [tab, setTab] = useState(initialTab);
  const [profile, setProfile] = useState<CompanyProfile>();
  const [profileError, setProfileError] = useState("");
  const [profileRevision, setProfileRevision] = useState(0);
  const [positionId, setPositionId] = useState<number | null>(null);
  const companyId = company.id;
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    getCompanyProfile(companyId, signal).then(
      (data) => { if (!signal.aborted) setProfile(data); },
      (error: unknown) => { if (!signal.aborted) setProfileError(errorMessage(error)); },
    );
    return () => controller.abort();
  }, [companyId, profileRevision]);
  const details = profile ?? company;
  const createdDate = details.createdAt ? new Date(details.createdAt) : null;
  const createdOn = createdDate && Number.isFinite(createdDate.getTime())
    ? createdDate.toLocaleDateString("vi-VN")
    : null;
  const totals = positionTotals(positions);
  return (
    <WorkflowModal
      wide
      title={details.name}
      onClose={onClose}
    >
      <div className="mb-5 flex flex-wrap gap-2 border-b border-slate-100 pb-4">
        {(
          [
            ["overview", "Hồ sơ doanh nghiệp", Building2],
            ["positions", "Vị trí & chỉ tiêu", BriefcaseBusiness],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            className={tab === id ? workflowPrimary : workflowSecondary}
            onClick={() => setTab(id)}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>
      {tab === "overview" && (
        <div className="space-y-3">
          <section className="space-y-2">
            <h3 className="font-bold text-slate-900">Tuyển dụng</h3>
            <dl className="grid gap-2 sm:grid-cols-3">
              {([
                ["Vị trí tuyển dụng", totals.count],
                ["Tổng chỉ tiêu", totals.capacity],
                ["Chỗ còn nhận (đang mở)", totals.available],
              ] as const).map(([label, value]) => (
                <div key={label} className="rounded-xl border border-orange-100 bg-orange-50/40 p-3">
                  <dt className="text-sm text-slate-600">{label}</dt>
                  <dd className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
                    {positionsLoading || positionsError ? "—" : value}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="text-xs text-slate-500">
              Phạm vi tuyển dụng: {scope}. Tổng chỉ tiêu gồm tất cả vị trí trong phạm vi này.
            </p>
            {positionsError && <Notice>{positionsError}</Notice>}
          </section>
          <section className="rounded-xl border border-slate-200 p-4">
            <h3 className="font-bold text-slate-900">Thông tin doanh nghiệp</h3>
            <dl className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {([
                ["Tên doanh nghiệp", details.name],
                ["Mã doanh nghiệp", details.code],
                ["Lĩnh vực", details.industry],
                ["Địa chỉ", details.address],
                ["Phân loại doanh nghiệp", <EnterpriseClassification isPriorityPartner={details.isPriorityPartner} />],
                ["Trạng thái hợp tác", details.status && <EnterpriseStatus status={details.status} />],
                ["Ngày tạo hồ sơ", createdOn],
              ] as const).map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-sm text-slate-600">{label}</dt>
                  <dd className="mt-1 break-words text-sm font-medium text-slate-800">{value || "Chưa cập nhật"}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="rounded-xl border border-slate-200 p-4">
            <h3 className="font-bold text-slate-900">Thông tin liên hệ</h3>
            <dl className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-3">
              {([
                ["Người liên hệ", details.contactPersonName],
                ["Email liên hệ", details.contactEmail],
                ["Số điện thoại", details.contactPhone],
              ] as const).map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-sm text-slate-600">{label}</dt>
                  <dd className="mt-1 break-words text-sm font-medium text-slate-800">{value || "Chưa cập nhật"}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="rounded-xl border border-slate-200 p-4">
            <h3 className="font-bold text-slate-900">Đại diện doanh nghiệp</h3>
            {profileError ? (
              <div className="mt-3 space-y-2">
                <div role="alert"><Notice>{profileError}</Notice></div>
                <button type="button" className={workflowSecondary} onClick={() => {
                  setProfileError("");
                  setProfileRevision((value) => value + 1);
                }}>Thử lại</button>
              </div>
            ) : !profile ? (
              <p role="status" className="mt-2 text-sm text-slate-500">Đang tải hồ sơ…</p>
            ) : profile.representatives.length ? (
              <ul className="mt-2 divide-y divide-slate-100">
                {profile.representatives.map((person) => (
                  <li key={person.id} className="py-2 last:pb-0">
                    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-3">
                      {([
                        ["Họ và tên", person.fullName],
                        ["Chức vụ", person.positionTitle],
                        ["Email", person.email],
                      ] as const).map(([label, value]) => (
                        <div key={label} className="min-w-0">
                          <dt className="text-sm text-slate-600">{label}</dt>
                          <dd className="mt-1 break-words text-sm font-medium text-slate-800">{value || "Chưa cập nhật"}</dd>
                        </div>
                      ))}
                    </dl>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-slate-500">Chưa có đại diện được liên kết.</p>
            )}
          </section>
        </div>
      )}
      {tab === "positions" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-slate-800">
                Vị trí & nhu cầu tiếp nhận
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                {scope}{!positionsLoading && !positionsError && ` · ${positions.length} vị trí · ${totals.open} đang mở`}
              </p>
            </div>
          </div>
          {positionsError ? (
            <Notice>{positionsError}</Notice>
          ) : positionsLoading ? (
            <p role="status" className="text-sm text-slate-500">Đang tải vị trí tuyển dụng…</p>
          ) : !positions.length ? (
            <p className="rounded-2xl border border-dashed p-10 text-center text-sm text-slate-500">
              Chưa có vị trí tuyển dụng trong phạm vi đã chọn.
            </p>
          ) : (
            <div className="max-h-[52vh] space-y-3 overflow-y-auto pr-1">
              {positions.map((p) => (
                <article
                  key={p.id}
                  className="rounded-2xl border border-slate-200 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h4 className="font-bold text-slate-800">{p.title}</h4>
                      <p className="mt-1 text-xs text-slate-500">
                        {p.recruitmentCode || `Vị trí #${p.id}`} ·{" "}
                        {p.semester?.name ||
                          p.semesterCode ||
                          `Kỳ OJT #${p.ojtSemesterId}`}
                      </p>
                    </div>
                    <EnterpriseStatus status={p.status} />
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-5 text-sm">
                    <span>
                      Chỉ tiêu{" "}
                      <strong className="ml-1 text-slate-900">
                        {p.capacity} SV
                      </strong>
                    </span>
                    <span
                      className={
                        p.status === "OPEN" && p.remainingSlots > 0
                          ? "text-emerald-700"
                          : "text-slate-500"
                      }
                    >
                      Còn trống <strong>{p.remainingSlots} chỗ</strong>
                    </span>
                    <button
                      className="ml-auto font-semibold text-orange-600 hover:underline"
                      onClick={() =>
                        setPositionId(positionId === p.id ? null : p.id)
                      }
                    >
                      {positionId === p.id ? "Thu gọn" : "Xem yêu cầu"}
                    </button>
                  </div>
                  {positionId === p.id && (
                    <div className="mt-4 space-y-3 border-t pt-4 text-sm text-slate-600">
                      <div>
                        <p className="font-semibold text-slate-800">
                          Mô tả công việc
                        </p>
                        <p className="mt-1 whitespace-pre-wrap">
                          {p.description || "Chưa cập nhật"}
                        </p>
                      </div>
                      <div>
                        <p className="font-semibold text-slate-800">Yêu cầu</p>
                        <p className="mt-1 whitespace-pre-wrap">
                          {p.requirements || "Chưa cập nhật"}
                        </p>
                      </div>
                      <p>
                        {p.location || "Chưa cập nhật địa điểm"}
                        {p.workMode ? ` · ${p.workMode}` : ""}
                      </p>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </WorkflowModal>
  );
}
