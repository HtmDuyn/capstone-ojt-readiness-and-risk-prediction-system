import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, ClipboardCheck, Download, Eye, Inbox, Loader2, Mail, Send } from 'lucide-react';
import { PageBanner } from '@/components/common/PageBanner';
import { OjtCertificateDialog } from '@/components/common/OjtCertificateDialog';
import { listOjtResults, exportOjtResults, publishOjtResults } from '@/services/qhdnService';
import { downloadFile } from '@/utils/shared/downloadFile';
import { useQhdnAcademicPeriods } from '@/hooks/qhdn/useQhdnAcademicPeriods';
import { AcademicPeriodFilter, WorkflowModal, workflowInput, workflowPrimary, workflowSecondary } from '@/components/qhdn/StudentWorkflowUi';
import { errorMessage, Notice, Pager, Table } from '@/components/qhdn/QhdnUi';
import { linkedOjtSemesterId, preferredAcademicPeriod } from '@/utils/qhdn/qhdnAcademicPeriods';
import { useQhdnPagedData } from '@/hooks/qhdn/useQhdnPagedData';
import { useQhdnCacheRefresh } from '@/hooks/qhdn/useQhdnCacheRefresh';
import { notifyQhdn } from '@/utils/qhdn/qhdnToast';

const statusLabels:Record<string,string>={SUBMITTED:'Chờ công bố',PUBLISHED:'Đã công bố'};
const scoreColumns=[
 {key:'completionScore',label:'Kỹ năng chuyên ngành'},
 {key:'skillScore',label:'Kỹ năng mềm'},
 {key:'attitudeScore',label:'Thái độ'},
 {key:'overallScore',label:'Điểm trung bình'},
] as const;

// Báo cáo OJT gồm xem điểm doanh nghiệp, công bố cho sinh viên và xuất dữ liệu theo kỳ.
export default function QhdnEnterpriseEvaluations(){
 const [certificateTarget,setCertificateTarget]=useState<{id:number;name:string}|null>(null);
 const [publishTarget,setPublishTarget]=useState<{semesterId:string;evaluationIds?:number[];studentName?:string}|null>(null);
 const [tab,setTab]=useState<'results'|'reports'>('results');
 const catalog=useQhdnAcademicPeriods('',false,true);
 const [periodStatusFilter,setPeriodStatusFilter]=useState<'ALL'|'ACTIVE'|'CLOSED'>('ALL');
 const filteredPeriods = useMemo(() => catalog.filteredPeriods.filter(period =>
  periodStatusFilter === 'ALL' || period.status === periodStatusFilter,
 ), [catalog.filteredPeriods, periodStatusFilter]);
 const selectedPeriod=filteredPeriods.find(period=>String(period.id)===catalog.periodId)||preferredAcademicPeriod(filteredPeriods);
 const linkedSemesterId=linkedOjtSemesterId(selectedPeriod);
 const periodSelection={...catalog,filteredPeriods,selectedPeriod,periodId:selectedPeriod?String(selectedPeriod.id):'',semesterId:linkedSemesterId===null?'':String(linkedSemesterId)};
 const {semesterId}=periodSelection;
 const canPublish=!!semesterId&&selectedPeriod?.status==='ACTIVE';
 const [busy,setBusy]=useState(false);
 const [publishBusy,setPublishBusy]=useState(false);
 const [limit,setLimit]=useState(10);
 const publishing = useRef(false);
 const results = useQhdnPagedData(
  (page, signal) => listOjtResults({ ojtSemesterId: Number(semesterId), page, limit }, signal).then(response => response.data),
  `${semesterId}:${limit}`,
  limit,
  !!semesterId && tab === 'results',
 );
 useQhdnCacheRefresh(['/ojt-results:'], () => {
  if (tab === 'results' && !publishing.current) results.reload();
 }, 300);
 const canSubmitPublication = canPublish && !results.pending && !results.error;
 // Tải báo cáo theo kỳ đã chọn. Giao diện vẫn giữ bảng điểm khi đồng bộ ở nền.
 const run=async(work:()=>Promise<unknown>,success:string)=>{
  if(busy||publishBusy||!semesterId)return;
  setBusy(true);
  try{await work();notifyQhdn(success);}catch(e){notifyQhdn(errorMessage(e),'error');}finally{setBusy(false);}
 };
 const exportResults=(format:'csv'|'pdf')=>run(()=>downloadFile(()=>exportOjtResults(Number(semesterId),format),`ojt-results-${semesterId}.${format}`),'Đã tải kết quả OJT.');
 const exportScoreReport=()=>run(()=>downloadFile(()=>exportOjtResults(Number(semesterId),'csv'),`ojt-score-report-${semesterId}.csv`),'Đã tải báo cáo điểm sinh viên.');
 useEffect(()=>{setPublishTarget(null);setCertificateTarget(null);},[semesterId,canPublish]);
 const openPublishAll=()=>setPublishTarget({semesterId});
 const openPublishOne=(evaluationId:number,studentName:string)=>setPublishTarget({semesterId,evaluationIds:[evaluationId],studentName});
 // Chặn gửi lặp và kiểm tra kỳ trong hộp xác nhận trước khi gọi API công bố.
 const confirmPublish = async () => {
  if (!publishTarget || !canSubmitPublication || publishTarget.semesterId !== semesterId || publishing.current) return;
  publishing.current = true;
  setPublishBusy(true);
  try{
   const response=await publishOjtResults({ojtSemesterId:Number(semesterId),reason:'QHDN công bố kết quả đánh giá OJT.',...(publishTarget.evaluationIds?{evaluationIds:publishTarget.evaluationIds}:{})});
   const result=response.data;
   const summary = result.published
    ? `Đã công bố ${result.published} kết quả, tạo thông báo hệ thống và xếp ${result.queuedEmails} email vào hàng đợi.`
    : 'Không có kết quả mới được công bố.';
   const alreadyPublished = result.alreadyPublished ? ` ${result.alreadyPublished} kết quả đã được công bố trước đó.` : '';
   const skipped = result.skipped ? ` ${result.skipped} hồ sơ bị bỏ qua do tài khoản hoặc trạng thái sinh viên không hoạt động.` : '';
   notifyQhdn(summary + alreadyPublished + skipped, result.skipped ? 'warning' : result.published ? 'success' : 'info');
   // Chỉ cập nhật ngay hồ sơ xác định được từ phản hồi. Công bố hàng loạt sẽ đồng bộ lại cả trang.
   const [evaluationId] = publishTarget.evaluationIds ?? [];
   if (evaluationId !== undefined && publishTarget.evaluationIds?.length === 1 && (result.published || result.alreadyPublished)) {
    results.updateItems(items => items.map(item => item.evaluationId === evaluationId
     ? { ...item, publishedToStudent: true, status: 'PUBLISHED' }
     : item));
   }
   setPublishTarget(null);
   results.reload();
  }catch(e){notifyQhdn(errorMessage(e),'error');setPublishTarget(null);}finally{publishing.current=false;setPublishBusy(false);}
 };
 return <div className="space-y-5 pb-10">
  <PageBanner variant="qhdn" title="Báo cáo OJT" description="Theo dõi điểm đánh giá doanh nghiệp, công bố trực tiếp cho sinh viên và xuất báo cáo điểm sinh viên theo học kỳ." badge="Phòng QHDN"/>
  <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
   <div role="tablist" aria-label="Nội dung báo cáo" className="flex gap-6 border-b border-slate-200 px-5">
    {([['results','Kết quả đánh giá'],['reports','Xuất báo cáo điểm']] as const).map(([id,label])=><button key={id} id={`report-tab-${id}`} role="tab" aria-selected={tab===id} aria-controls={`report-panel-${id}`} type="button" disabled={busy||publishBusy} onClick={()=>setTab(id)} className={'border-b-2 px-0.5 py-4 text-sm font-semibold transition focus-visible:outline-orange-500 '+(tab===id?'border-orange-600 text-orange-700':'border-transparent text-slate-500 hover:text-slate-800')}>{label}</button>)}
   </div>
   <div className="flex flex-wrap items-end gap-3 border-b border-slate-100 bg-slate-50/60 px-5 py-4">
    <AcademicPeriodFilter selection={periodSelection} disabled={busy||publishBusy||!!publishTarget}/>
    <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-500">Trạng thái kỳ OJT
     <select aria-label="Lọc trạng thái kỳ OJT" className={workflowInput+' w-auto min-w-44'} value={periodStatusFilter} disabled={busy||publishBusy||catalog.loading||!!publishTarget} onChange={event=>setPeriodStatusFilter(event.target.value as 'ALL'|'ACTIVE'|'CLOSED')}>
      <option value="ALL">Tất cả trạng thái</option>
      <option value="ACTIVE">Đang diễn ra</option>
      <option value="CLOSED">Đã đóng</option>
     </select>
    </label>
   </div>
   {catalog.error&&<div className="px-5 pt-4"><Notice>{catalog.error}</Notice></div>}
   <div id={`report-panel-${tab}`} role="tabpanel" aria-labelledby={`report-tab-${tab}`}>
    {tab==='results'?<>
     <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"><div><h2 className="font-semibold text-slate-900">Kết quả OJT</h2><p className="mt-1 text-xs text-slate-500">{results.busy?'Đang tải dữ liệu…':`${results.data.total} kết quả trong học kỳ đã chọn`}</p></div><div className="flex flex-wrap gap-2"><button type="button" className={workflowPrimary+' !py-2'} disabled={busy||publishBusy||!canSubmitPublication||!results.data.total} onClick={openPublishAll}><Send size={14}/>{publishBusy?'Đang công bố…':'Công bố hàng loạt'}</button>{(['csv','pdf'] as const).map(format=><button key={format} type="button" className={workflowSecondary+' !py-2'} disabled={busy||publishBusy||results.busy||!semesterId} onClick={()=>exportResults(format)}><Download size={14}/>{format.toUpperCase()}</button>)}</div></div>
     {results.error && <div className="space-y-2 px-5 pb-5"><Notice>{results.error}</Notice><button type="button" className={workflowSecondary} onClick={results.reload}>Tải lại kết quả</button></div>}
     {results.pending && !results.busy && <p role="status" className="px-5 pb-3 text-xs text-slate-500">Đang đồng bộ kết quả…</p>}
     {(!results.error || results.data.items.length > 0) && <Table headers={['STT','Sinh viên','Doanh nghiệp',...scoreColumns.map(column=>column.label),'Nhận xét','Trạng thái','Chứng chỉ','Thao tác']}>
      {results.busy?<tr><td colSpan={11} className="h-40 text-center text-slate-500" role="status">Đang tải kết quả…</td></tr>:!results.data.items.length?<tr><td colSpan={11}><div className="flex min-h-48 flex-col items-center justify-center gap-2 text-slate-400"><Inbox size={30} strokeWidth={1.5}/><p className="text-sm text-slate-500">{!semesterId?'Chưa có kỳ OJT phù hợp với bộ lọc.':'Chưa có điểm đánh giá doanh nghiệp trong học kỳ này.'}</p></div></td></tr>:results.data.items.map((result,index)=><tr key={result.evaluationId??result.id} className="hover:bg-slate-50/70"><td className="text-center tabular-nums text-slate-400">{(results.page-1)*results.data.limit+index+1}</td><td><p className="font-medium text-slate-800">{result.fullName||'—'}</p><p className="mt-0.5 text-xs text-slate-500">{result.studentCode}</p></td><td className="text-slate-600">{result.enterpriseName||result.company?.name||'—'}</td>{scoreColumns.map(column=><td key={column.key} className={'tabular-nums '+(column.key==='overallScore'?'font-bold text-orange-600':'font-semibold')}>{result[column.key]==null?'—':Number(result[column.key])}</td>)}<td>{result.comments?.trim()?<details className="max-w-64 text-sm text-slate-600"><summary className="cursor-pointer font-medium text-blue-600">Xem nhận xét</summary><p className="mt-2 whitespace-pre-wrap break-words">{result.comments}</p></details>:<span className="text-slate-400">—</span>}</td><td><span className="whitespace-nowrap rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">{statusLabels[result.status]||result.status}</span></td><td><button type="button" className="whitespace-nowrap rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-orange-50 disabled:opacity-50" disabled={busy||publishBusy||!result.assignmentId} onClick={()=>setCertificateTarget({id:result.assignmentId,name:result.fullName})}>Chứng chỉ</button></td><td>{result.publishedToStudent?<span className="whitespace-nowrap rounded-md bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">Đã công bố</span>:canPublish&&result.evaluationId?<button type="button" className="whitespace-nowrap rounded-lg border border-orange-200 px-2.5 py-1.5 text-xs font-semibold text-orange-700 transition hover:bg-orange-50 disabled:opacity-50" disabled={busy||publishBusy||!canSubmitPublication} onClick={()=>{const evaluationId=result.evaluationId;if(evaluationId)openPublishOne(evaluationId,result.fullName);}}>Công bố</button>:<span className="text-xs text-slate-400">—</span>}</td></tr>)}
     </Table>}
     <div className="border-t border-slate-100 px-5 py-4"><Pager page={results.page} total={results.data.total} limit={limit} busy={busy||publishBusy||results.pending} onChange={results.setPage} onLimitChange={size=>{results.setPage(1);setLimit(size);}}/></div>
    </>:<div className="space-y-5 p-5 sm:p-6">
     <div><h2 className="font-semibold text-slate-900">Xuất báo cáo điểm sinh viên</h2><p className="mt-1 text-sm text-slate-500">Tải danh sách điểm đánh giá OJT của sinh viên trong học kỳ đã chọn.</p></div>
     <div className="flex flex-wrap items-end gap-3"><button type="button" className={workflowPrimary} disabled={busy||!semesterId} onClick={exportScoreReport}><Download size={16}/>{busy?'Đang xuất…':'Tải báo cáo điểm CSV'}</button></div>
     {!catalog.loading&&!semesterId&&<p className="border-t border-slate-100 pt-4 text-sm text-amber-700">Học kỳ này chưa liên kết kỳ OJT. Hãy chọn học kỳ khác để xuất báo cáo.</p>}
    </div>}
   </div>
  </section>
  {certificateTarget&&<OjtCertificateDialog assignmentId={certificateTarget.id} studentName={certificateTarget.name} onClose={()=>setCertificateTarget(null)} onSaved={notifyQhdn}/>}
  {publishTarget&&<WorkflowModal title="Xác nhận công bố điểm OJT" subtitle="Kiểm tra thông tin trước khi công bố cho sinh viên." busy={publishBusy} onClose={()=>setPublishTarget(null)}>
   <div className="space-y-5" aria-busy={publishBusy}>
    <div className="flex items-start gap-3">
     <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-orange-50 text-orange-600">{publishBusy?<Loader2 size={21} className="animate-spin" aria-hidden="true"/>:<ClipboardCheck size={21} aria-hidden="true"/>}</span>
     <div className="min-w-0">
      <p role="status" className="text-sm font-semibold text-orange-700">{publishBusy?'Đang công bố kết quả':'Chuẩn bị xác nhận'}</p>
      <p className="mt-1 text-sm leading-relaxed text-slate-500">{publishBusy?'Vui lòng chờ hệ thống xử lý.':'Kết quả sẽ được gửi sau khi bạn bấm Xác nhận công bố.'}</p>
     </div>
    </div>
    <dl className="divide-y divide-slate-100 border-y border-slate-200 text-sm">
     <div className="grid gap-1 py-3 sm:grid-cols-[100px_1fr] sm:gap-4"><dt className="text-slate-500">Học kỳ</dt><dd className="break-words font-medium text-slate-900">{selectedPeriod?.name}</dd></div>
     <div className="grid gap-1 py-3 sm:grid-cols-[100px_1fr] sm:gap-4"><dt className="text-slate-500">Phạm vi</dt><dd className="break-words font-medium text-slate-900">{publishTarget.evaluationIds?publishTarget.studentName||'Sinh viên đã chọn':'Toàn bộ kết quả đủ điều kiện trong kỳ OJT'}</dd></div>
    </dl>
    <div>
     <h3 className="text-sm font-semibold text-slate-900">Sau khi công bố</h3>
     <ul className="mt-3 space-y-3 text-sm leading-relaxed text-slate-600">
      <li className="flex items-start gap-2.5"><Eye size={17} className="mt-0.5 shrink-0 text-blue-500" aria-hidden="true"/><span>Sinh viên xem được điểm và nhận xét tại mục <strong className="font-medium text-slate-800">Kết quả đánh giá OJT</strong>.</span></li>
      <li className="flex items-start gap-2.5"><Bell size={17} className="mt-0.5 shrink-0 text-blue-500" aria-hidden="true"/><span>Sinh viên nhận thông báo trên hệ thống.</span></li>
      <li className="flex items-start gap-2.5"><Mail size={17} className="mt-0.5 shrink-0 text-blue-500" aria-hidden="true"/><span>Thông báo qua email sẽ được gửi đến sinh viên có địa chỉ email.</span></li>
     </ul>
    </div>
    {!publishTarget.evaluationIds&&<p className="border-l-2 border-orange-300 pl-3 text-xs leading-relaxed text-slate-500">Chỉ công bố kết quả đủ điều kiện chưa được công bố trước đó.</p>}
    <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end sm:gap-3">
     <button type="button" className={workflowSecondary} disabled={publishBusy} onClick={()=>setPublishTarget(null)}>Hủy</button>
     <button type="button" className={workflowPrimary} disabled={publishBusy||!canSubmitPublication} onClick={confirmPublish}>{publishBusy?<Loader2 size={16} className="animate-spin" aria-hidden="true"/>:<Send size={16} aria-hidden="true"/>}{publishBusy?'Đang công bố…':'Xác nhận công bố'}</button>
    </div>
   </div>
  </WorkflowModal>}
 </div>;
}
