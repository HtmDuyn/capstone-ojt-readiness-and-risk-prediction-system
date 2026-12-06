import type { ImportCommitResponse } from '@/types/education/import.types';

export function StudentImportResults({ result }: { result: ImportCommitResponse }) {
  return <div className="space-y-2 rounded-lg bg-white p-3 text-slate-700">
    <p className="font-semibold">Chi tiết sinh viên đã import</p>
    <p>Đã tạo mới {result.created} tài khoản, cập nhật {result.updated} hồ sơ.</p>
    {result.students?.length ? <div className="overflow-x-auto" aria-live="polite">
      <table className="w-full min-w-[600px] border-collapse text-left text-sm">
        <thead><tr className="text-slate-500">
          <th scope="col" className="px-2 py-2 font-semibold">STT</th>
          <th scope="col" className="px-2 py-2 font-semibold">Mã sinh viên</th>
          <th scope="col" className="px-2 py-2 font-semibold">Email</th>
          <th scope="col" className="px-2 py-2 font-semibold">Kết quả</th>
          <th scope="col" className="px-2 py-2 font-semibold">OJT202</th>
        </tr></thead>
        <tbody>{result.students.map((student, index) => <tr key={student.studentCode} className="align-top">
          <td className="px-2 py-2 tabular-nums">{index + 1}</td>
          <td className="px-2 py-2 font-medium">{student.studentCode}</td>
          <td className="px-2 py-2 break-all">{student.email ?? '—'}</td>
          <td className="px-2 py-2">{student.action === 'CREATED' ? 'Tạo mới' : 'Cập nhật'}</td>
          <td className="px-2 py-2">{student.hasPassedOjt202 === true ? <span className="font-semibold text-emerald-700">PASSED</span> : '—'}</td>
        </tr>)}</tbody>
      </table>
    </div> : <p>Chưa tải được chi tiết sinh viên đã import.</p>}
  </div>;
}
