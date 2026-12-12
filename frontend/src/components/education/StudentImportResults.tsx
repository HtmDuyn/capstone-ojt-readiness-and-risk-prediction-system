import type { ImportCommitResponse } from '@/types/education/import.types';
import { educationTableScrollClass, educationTableClass, educationTableHeaderCellClass, educationTableCellClass, educationTableCodeClass } from '@/utils/education/educationTableUi';
import { educationTableHeadClass, educationTableRowClass } from '@/utils/education/educationWorkspaceUi';
import { EmptyState } from './EducationUi';

export function StudentImportResults({ result }: { result: ImportCommitResponse }) {
  return <div className="min-w-0 space-y-4 text-sm text-slate-700">
    <p className="font-semibold text-slate-900">Chi tiết sinh viên đã import</p>
    <p className="leading-6 text-slate-500">Đã tạo mới {result.created} tài khoản, cập nhật {result.updated} hồ sơ.</p>
    {result.students?.length ? <div className={`${educationTableScrollClass} rounded-2xl border border-slate-200`} role="region" tabIndex={0} aria-label="Kết quả nhập dữ liệu sinh viên" aria-live="polite">
      <table className={`${educationTableClass} min-w-[600px]`}>
        <thead className={educationTableHeadClass}><tr>
          <th scope="col" className={educationTableHeaderCellClass}>STT</th>
          <th scope="col" className={educationTableHeaderCellClass}>Mã sinh viên</th>
          <th scope="col" className={educationTableHeaderCellClass}>Email</th>
          <th scope="col" className={educationTableHeaderCellClass}>Kết quả</th>
          <th scope="col" className={educationTableHeaderCellClass}>OJT202</th>
        </tr></thead>
        <tbody className="divide-y divide-slate-100">{result.students.map((student, index) => <tr key={student.studentCode} className={educationTableRowClass}>
          <td className={`${educationTableCellClass} tabular-nums`}>{index + 1}</td>
          <td className={`${educationTableCellClass} font-medium`}><span className={educationTableCodeClass}>{student.studentCode}</span></td>
          <td className={`${educationTableCellClass} break-all`}>{student.email ?? '—'}</td>
          <td className={educationTableCellClass}><span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${student.action === 'CREATED' ? 'border-emerald-100 bg-emerald-50 text-emerald-700' : 'border-blue-100 bg-blue-50 text-blue-700'}`}>{student.action === 'CREATED' ? 'Tạo mới' : 'Cập nhật'}</span></td>
          <td className={educationTableCellClass}>{student.hasPassedOjt202 === true ? <span className="inline-flex rounded-full border border-emerald-100 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">PASSED</span> : '—'}</td>
        </tr>)}</tbody>
      </table>
    </div> : <EmptyState compact title="Chưa tải được chi tiết sinh viên đã import." />}
  </div>;
}
