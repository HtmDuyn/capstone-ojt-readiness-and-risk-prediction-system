import { useEffect, useState } from 'react';
import { importService } from '@/services/educationService';
import type { ImportCommitResponse } from '@/types/education/import.types';
import { deliveryIssue } from '@/utils/shared/emailDelivery';

function statusText(student: NonNullable<ImportCommitResponse['students']>[number]) {
  if (student.action !== 'CREATED') return 'Tài khoản đã tồn tại: cập nhật hồ sơ, không gửi lại email cấp tài khoản.';
  if (student.emailStatus === 'PENDING') {
    const code = student.emailLastError ?? '';
    if (/^EAUTH(?:_|$)/.test(code)) return deliveryIssue('AUTH');
    if (/^BREVO_FORBIDDEN(?:_|$)/.test(code)) return deliveryIssue('PERMISSION');
    if (/^BREVO_RATE_LIMIT(?:_|$)/.test(code)) return deliveryIssue('RATE_LIMIT');
  }
  switch (student.emailStatus) {
    case 'SENT': return 'Email đã được gửi đi. Sinh viên vui lòng kiểm tra Hộp thư đến và Thư rác.';
    case 'PENDING': return 'Đang chờ gửi email cấp tài khoản.';
    case 'SENDING': return 'Đang gửi email cấp tài khoản.';
    case 'FAILED': return 'Gửi email thất bại. Liên hệ quản trị viên để kiểm tra và gửi lại.';
    case 'CANCELLED': return 'Email đã hủy hoặc thông tin đăng nhập tạm đã hết hạn. Liên hệ quản trị viên.';
    default: return 'Chưa có email trong hàng đợi. Liên hệ quản trị viên để kiểm tra.';
  }
}

export function StudentImportEmailStatus({ result }: { result: ImportCommitResponse }) {
  const [current, setCurrent] = useState(result);
  const [error, setError] = useState('');
  useEffect(() => { setCurrent(result); setError(''); }, [result]);
  const pending = current.students?.some(s => s.action === 'CREATED' && ['PENDING', 'SENDING'].includes(s.emailStatus));
  useEffect(() => {
    if (!result.importId || !pending) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      importService.getStudentImport(result.importId!, controller.signal)
        .then(data => { setCurrent(data); setError(''); })
        .catch(() => { if (!controller.signal.aborted) setError('Chưa cập nhật được trạng thái email. Vui lòng tải lại trang để kiểm tra.'); });
    }, 15000);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [result.importId, pending, current]);
  return <div className="space-y-2 rounded-lg bg-white p-3 text-slate-700">
    <p className="font-semibold">Email cấp tài khoản sinh viên</p>
    <p>Đã tạo mới {current.created} tài khoản, cập nhật {current.updated} hồ sơ. Import thành công không đồng nghĩa email đã gửi thành công.</p>
    {current.students?.length ? <div className="overflow-x-auto" aria-live="polite">
      <table className="w-full min-w-[760px] border-collapse text-left text-sm">
        <thead><tr className="text-slate-500">
          <th scope="col" className="px-2 py-2 font-semibold">STT</th>
          <th scope="col" className="px-2 py-2 font-semibold">Mã sinh viên</th>
          <th scope="col" className="px-2 py-2 font-semibold">Email</th>
          <th scope="col" className="px-2 py-2 font-semibold">Kết quả</th>
          <th scope="col" className="px-2 py-2 font-semibold">OJT202</th>
          <th scope="col" className="px-2 py-2 font-semibold">Trạng thái email</th>
        </tr></thead>
        <tbody>{current.students.map((student, index) => <tr key={student.studentCode} className="align-top">
          <td className="px-2 py-2 tabular-nums">{index + 1}</td>
          <td className="px-2 py-2 font-medium">{student.studentCode}</td>
          <td className="px-2 py-2 break-all">{student.email ?? '—'}</td>
          <td className="px-2 py-2">{student.action === 'CREATED' ? 'Tạo mới' : 'Cập nhật'}</td>
          <td className="px-2 py-2">{student.ojt202EligibilityAssigned ? <span className="font-semibold text-emerald-700">Đủ điều kiện</span> : student.hasPassedOjt202 ? 'Đã đạt, chưa gán' : '—'}</td>
          <td className="px-2 py-2">{statusText(student)}</td>
        </tr>)}</tbody>
      </table>
    </div> : <p>{current.created === 0 ? 'Các tài khoản đã tồn tại nên không tạo email cấp tài khoản mới.' : 'Chưa tải được chi tiết trạng thái gửi email.'}</p>}
    {error && <p role="alert" className="text-amber-800">{error}</p>}
  </div>;
}
