export function ojtFinalResultLabel(result: { outcome: string | null; status: string }): string {
  if (result.outcome === 'PASSED') return 'Đạt';
  if (result.outcome === 'FAILED') return 'Không đạt';
  if (result.status === 'CONFIRMED') return 'Đã xác nhận';
  if (result.status === 'PUBLISHED') return 'Đã công bố';
  if (result.status === 'PENDING_ACADEMIC_CONFIRMATION') return 'Chờ xác nhận';
  if (result.status === 'REVISION_REQUESTED') return 'Chờ QHDN đối soát';
  return result.outcome || 'Chưa công bố kết quả';
}
