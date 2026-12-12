import { useRef, useState, type FormEvent } from 'react';
import { FileText, Send, Upload } from 'lucide-react';
import { studentPost, uploadStudentCv } from '@/services/studentService';
import type { CV, Profile } from '@/types/student/portal';
import { StudentDialog } from './StudentDialog';
import { buttonClass, inputClass } from './PortalUI';
import { explainOjtBlockers, ojtError, type Opportunity, type PartnerCompany } from '@/utils/student/ojt';

export function OjtApplicationDialog({ profile, companies, opportunities, initialPosition, cv, onUploaded, onSubmitted, onClose }: {
  profile: Pick<Profile, 'phone' | 'email' | 'fullName' | 'studentCode'>; companies: PartnerCompany[]; opportunities: Opportunity[];
  initialPosition?: Opportunity; cv: CV | null; onUploaded: (cv: CV) => void;
  onSubmitted: () => void; onClose: () => void;
}) {
  const selectedInitialPosition = initialPosition ?? opportunities.find(item => item.canApply);
  const [companyId, setCompanyId] = useState(String(selectedInitialPosition?.company.id ?? ''));
  const [positionKey, setPositionKey] = useState(selectedInitialPosition ? `${selectedInitialPosition.postId}:${selectedInitialPosition.id}` : '');
  const [phone, setPhone] = useState(profile.phone || '0900000000');
  const [email, setEmail] = useState(profile.email);
  const [coverLetter, setCoverLetter] = useState(() => `Tôi là ${profile.fullName}, sinh viên mã số ${profile.studentCode}. Tôi mong muốn ứng tuyển vị trí ${selectedInitialPosition?.title ?? 'thực tập tại Quý Công ty'} để vận dụng kiến thức đã học, tích lũy kinh nghiệm thực tế và đóng góp vào công việc của đội ngũ. Tôi sẵn sàng trao đổi thêm về hồ sơ và thời gian thực tập.`);
  const [certificates, setCertificates] = useState<{name:string;url:string}[]>([{ name: 'Chứng chỉ ngoại ngữ (mẫu — cập nhật chứng chỉ của bạn)', url: 'https://example.com/chung-chi-mau' }]);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const positions = opportunities.filter((item) => String(item.company.id) === companyId);
  const selected = positions.find((item) => `${item.postId}:${item.id}` === positionKey);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (lock.current || !selected?.canApply || !selected.applicationWindowId) return;
    if (!file && !cv) { setError('Vui lòng tải CV PDF hoặc lưu CV ở mục CV của tôi trước khi nộp đơn.'); return; }
    lock.current = true; setBusy(true); setError('');
    try {
      if (file) { onUploaded(await uploadStudentCv(file)); setFile(null); }
      await studentPost('/job-applications', {
        windowId: selected.applicationWindowId, postId: selected.postId, positionId: selected.id,
        coverLetter: coverLetter.trim() || null,
        certificates,
        application: { contactPhone: phone.trim(), contactEmail: email.trim() },
      });
      onSubmitted();
    } catch (err) { setError(ojtError(err)); }
    finally { lock.current = false; setBusy(false); }
  }
  return (
    <StudentDialog title="Nộp đơn đăng ký OJT" onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="space-y-5">
        <p className="text-sm text-slate-500">{profile.fullName} · {profile.studentCode}. Đơn được gửi đến doanh nghiệp bạn chọn.</p>
        <fieldset disabled={busy} className="space-y-4 disabled:opacity-60">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-sm font-medium">Doanh nghiệp <span className="text-orange-600">*</span>
              <select required value={companyId} onChange={(event) => { setCompanyId(event.target.value); setPositionKey(''); }} className={inputClass}>
                <option value="">Chọn doanh nghiệp</option>
                {companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
              </select>
            </label>
            <label className="space-y-2 text-sm font-medium">Vị trí ứng tuyển <span className="text-orange-600">*</span>
              <select required value={positionKey} disabled={!companyId} onChange={(event) => setPositionKey(event.target.value)} className={inputClass}>
                <option value="">Chọn vị trí</option>
                {positions.map((item) => <option key={`${item.postId}:${item.id}`} value={`${item.postId}:${item.id}`}>{item.title} · {item.remainingSlots} chỗ</option>)}
              </select>
            </label>
          </div>
          {selected && !selected.canApply && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{explainOjtBlockers(selected.blockers)}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-sm font-medium">Email liên hệ <span className="text-orange-600">*</span><input type="email" required maxLength={100} value={email} onChange={(event) => setEmail(event.target.value)} className={inputClass} /></label>
            <label className="space-y-2 text-sm font-medium">Số điện thoại <span className="text-orange-600">*</span><input type="tel" required maxLength={20} value={phone} onChange={(event) => setPhone(event.target.value)} className={inputClass} /></label>
          </div>
          <label className="block space-y-2 text-sm font-medium">
            <span>Thư ứng tuyển <span className="font-normal text-slate-500">(không bắt buộc)</span></span>
            <textarea rows={5} maxLength={5000} value={coverLetter} onChange={event=>setCoverLetter(event.target.value)} className={inputClass+' resize-y leading-relaxed'} placeholder="Thư ứng tuyển" />
            <span className="flex justify-between gap-3 text-xs font-normal text-slate-500"><span>Nội dung này sẽ được gửi cùng hồ sơ đến doanh nghiệp.</span><span className="shrink-0">{coverLetter.length}/5.000</span></span>
          </label>
          <div className="space-y-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4">
            <p className="flex items-center gap-2 text-sm font-semibold"><FileText size={17} />CV ứng tuyển <span className="text-orange-600">*</span></p>
            {cv && <p className="break-all text-sm text-slate-600">CV đã lưu: <strong>{cv.fileName}</strong>. File này sẽ được đính kèm nếu bạn không chọn CV mới.</p>}
            <label className="block space-y-2 text-sm text-slate-600"><span className="flex items-center gap-2"><Upload size={15} />{cv ? 'Thay bằng CV mới (PDF, tối đa 10 MB)' : 'Tải CV PDF (tối đa 10 MB)'}</span>
              <input type="file" accept="application/pdf,.pdf" required={!cv} onChange={(event) => setFile(event.target.files?.[0] ?? null)} className={inputClass} />
            </label>
            <p className="text-xs text-slate-500">CV mới cũng được lưu vào hồ sơ cá nhân. CV đã gửi trong đơn trước được giữ nguyên.</p>
          </div>
          <div className="space-y-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4">
            <p className="text-sm font-medium">Chứng chỉ bổ sung <span className="font-normal text-slate-500">(không bắt buộc)</span></p>
            <p className="text-xs text-slate-500">Thêm tên chứng chỉ và đường dẫn xem chứng chỉ, tối đa 5 mục. Hãy cấp quyền xem đường dẫn cho người nhận hồ sơ.</p>
            {certificates.map((item,index)=><div key={index} className="grid gap-3 sm:grid-cols-[1fr_1.5fr_auto]">
              <label className="space-y-1 text-sm">Tên chứng chỉ<input required maxLength={200} value={item.name} placeholder="Tên chứng chỉ đã đạt" className={inputClass} onChange={e=>setCertificates(current=>current.map((row,i)=>i===index?{...row,name:e.target.value}:row))} /></label>
              <label className="space-y-1 text-sm">Đường dẫn<input required type="url" pattern="https?://.+" maxLength={2000} value={item.url} placeholder="Liên kết đến chứng chỉ" className={inputClass} onChange={e=>setCertificates(current=>current.map((row,i)=>i===index?{...row,url:e.target.value}:row))} /></label>
              <button type="button" onClick={()=>setCertificates(current=>current.filter((_,i)=>i!==index))} className="self-end rounded-xl px-3 py-3 text-sm text-red-600" aria-label={`Bỏ chứng chỉ ${index+1}`}>Bỏ</button>
            </div>)}
            <button type="button" disabled={certificates.length>=5} onClick={()=>setCertificates(current=>[...current,{name:'',url:''}])} className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium disabled:opacity-50">+ Thêm chứng chỉ</button>
          </div>
        </fieldset>
        {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
          <button type="button" disabled={busy} onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold">Hủy</button>
          <button type="submit" disabled={busy || !selected?.canApply || !selected.applicationWindowId} className={buttonClass + ' inline-flex items-center gap-2'}><Send size={16} />{busy ? 'Đang gửi hồ sơ...' : 'Gửi đơn đăng ký'}</button>
        </div>
      </form>
    </StudentDialog>
  );
}
