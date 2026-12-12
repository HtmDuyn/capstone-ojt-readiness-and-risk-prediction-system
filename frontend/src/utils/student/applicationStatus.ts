export interface ApplicationStatusSource {
  status: string;
  reviewNote?: string | null;
  coordination?: { decision?: string | null; rejectReason?: string | null } | null;
}

export function studentApplicationState(application: ApplicationStatusSource) {
  const status = application.status.toUpperCase();
  const decision = application.coordination?.decision?.toUpperCase();
  if (decision === 'ACCEPTED' || decision === 'ACCEPT' || decision === 'APPROVED' || status === 'ACCEPTED') return 'accepted';
  if (decision === 'REJECTED' || decision === 'REJECT' || status === 'REJECTED') return 'rejected';
  if (status === 'WITHDRAWN') return 'withdrawn';
  if (decision === 'PENDING' || ['SUBMITTED', 'PENDING', 'REVIEWING', 'INTERVIEW', 'OFFERED', 'APPROVED', 'HANDED_OFF'].includes(status)) return 'pending';
  return 'unknown';
}

export function applicationRejectionReason(application: ApplicationStatusSource) {
  // Phản hồi doanh nghiệp có thể nằm ở điều phối hoặc trực tiếp trên hồ sơ ứng tuyển.
  return application.coordination?.rejectReason?.trim() || application.reviewNote?.trim()
    || 'Doanh nghiệp chưa cập nhật lý do từ chối.';
}
