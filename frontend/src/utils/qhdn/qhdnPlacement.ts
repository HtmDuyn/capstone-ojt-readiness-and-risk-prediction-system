export const placementStatuses = ["REJECTED", "ACCEPTED", "APPLIED", "WAITING_RESPONSE", "NOT_APPLIED"] as const;
export type PlacementStatus = typeof placementStatuses[number];

export const placementStatusLabels: Record<PlacementStatus, string> = {
  REJECTED: "Doanh nghiệp từ chối",
  ACCEPTED: "Doanh nghiệp đã nhận",
  APPLIED: "Đã ứng tuyển",
  WAITING_RESPONSE: "Chờ phản hồi DN",
  NOT_APPLIED: "Chưa ứng tuyển",
};

export const placementStatusColors: Record<PlacementStatus, string> = {
  REJECTED: "border-rose-200 bg-rose-50 text-rose-700",
  ACCEPTED: "border-blue-200 bg-blue-50 text-blue-700",
  APPLIED: "border-amber-200 bg-amber-50 text-amber-800",
  WAITING_RESPONSE: "border-violet-200 bg-violet-50 text-violet-700",
  NOT_APPLIED: "border-slate-200 bg-slate-100 text-slate-600",
};

export function placementStatus(student: { receivedAt?: string | null; hasAssignment?:boolean;decision?: string | null; applicationId?: number | null; applicationStatus?: string | null }): PlacementStatus {
  const decision = String(student.decision || "").trim().toUpperCase();
  if (["REJECTED", "REJECT"].includes(decision)) return "REJECTED";
  if (student.receivedAt || student.hasAssignment || ["ACCEPTED", "ACCEPT", "APPROVED"].includes(decision)) return "ACCEPTED";
  if (["PENDING", "WAITING", "WAITING_RESPONSE"].includes(decision)) return "WAITING_RESPONSE";
  if (!decision && student.applicationId) {
    if (student.applicationStatus === 'REJECTED') return "REJECTED";
    if (student.applicationStatus === 'ACCEPTED') return "ACCEPTED";
    if (['SUBMITTED', 'REVIEWING', 'INTERVIEW', 'OFFERED'].includes(student.applicationStatus ?? '')) return "APPLIED";
  }
  return "NOT_APPLIED";
}
