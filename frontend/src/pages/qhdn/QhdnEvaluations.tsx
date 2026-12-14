import { resultScoreColumns, resultScore, scoreLabel } from '@/utils/shared/ojtResultScores';
import { useEffect, useState } from 'react';
import { Bell, ClipboardCheck, Download, Eye, Inbox, Loader2, LockKeyhole, Mail, MessageSquareText, Send } from 'lucide-react';
import { QhdnPageHeader } from '@/components/qhdn/QhdnPageHeader';
import { OjtCertificateDialog } from '@/components/common/OjtCertificateDialog';
import { listOjtResults, exportOjtResults, publishOjtResults } from '@/services/qhdnService';
import { downloadFile } from '@/utils/shared/downloadFile';
import { useQhdnAcademicPeriods } from '@/hooks/qhdn/useQhdnAcademicPeriods';
import { AcademicPeriodFilter, WorkflowModal, workflowPrimary, workflowSecondary } from '@/components/qhdn/StudentWorkflowUi';
import { errorMessage, Notice, Pager, Table, usePaged } from '@/components/qhdn/QhdnUi';
import { linkedOjtSemesterId, preferredAcademicPeriod } from '@/utils/qhdn/qhdnAcademicPeriods';
import { useQhdnCacheRefresh } from '@/hooks/qhdn/useQhdnCacheRefresh';
import { notifyQhdn } from '@/utils/qhdn/qhdnToast';
import type { OjtResultItem } from '@/types/qhdn/qhdnTypes';

const statusLabels:Record<string,string>={SUBMITTED:'Chờ công bố',PUBLISHED:'Đã công bố'};
type PeriodStatusFilter = 'ALL' | 'PLANNED' | 'ACTIVE' | 'CLOSED';
const defaultReportPeriodCode = 'SPRING2027';

function OutcomeCell({ result, published }: { result: OjtResultItem; published: boolean }) {
 const { outcome, ojtPassScore: threshold, failureReasons = [] } = result;
 const passed = outcome === 'PASSED';
 const failed = outcome === 'FAILED';
 const belowThreshold = failed && failureReasons.includes('BELOW_THRESHOLD');
 const zeroCriterion = failed && failureReasons.includes('ZERO_WEIGHTED_CRITERION');
 const tone = passed ? 'bg-[var(--qhdn-page-success-tint)] text-[var(--qhdn-page-success)]' : failed ? 'bg-[var(--qhdn-page-danger-tint)] text-[var(--ojt-danger)]' : 'bg-[var(--ojt-paper)] text-[var(--ojt-muted)]';
 return <td>
  <span className={`whitespace-nowrap rounded-md px-2 py-1 text-xs font-semibold ${tone}`}>
   {passed ? 'Đạt' : failed ? 'Không đạt' : 'Chưa cấu hình ngưỡng'}
  </span>
  <div className="mt-1 space-y-0.5 text-[10px] leading-tight text-[color-mix(in_srgb,var(--ojt-muted)_82%,var(--ojt-surface))]">
   {zeroCriterion && <p className="whitespace-nowrap">Có tiêu chí 0 điểm</p>}
   {belowThreshold
    ? <p>Điểm tổng dưới ngưỡng {published ? 'hiện tại ' : ''}{threshold}/10</p>
    : threshold != null && <p className="whitespace-nowrap">Ngưỡng {threshold}/10</p>}
  </div>
 </td>;
}

export default function QhdnEnterpriseEvaluations(){
 const [commentTarget,setCommentTarget]=useState<{name?:string|null;studentCode?:string|null;text:string}|null>(null);
 const [certificateTarget,setCertificateTarget]=useState<{id:number;name:string}|null>(null);
 const [publishTarget,setPublishTarget]=useState<{semesterId:string;evaluationIds?:number[];studentName?:string}|null>(null);
 const [tab,setTab]=useState<'results'|'reports'>('results');
 const catalog=useQhdnAcademicPeriods('',false,true,true);
 const [periodStatusFilter,setPeriodStatusFilter]=useState<PeriodStatusFilter>('ALL');
 const filteredPeriods=catalog.filteredPeriods.filter(period=>periodStatusFilter==='ALL'||period.status===periodStatusFilter);
 const selectedPeriod = filteredPeriods.find(period => String(period.id) === catalog.requestedPeriodId)
  ?? filteredPeriods.find(period => period.periodCode === defaultReportPeriodCode)
  ?? preferredAcademicPeriod(filteredPeriods);
 const linkedSemesterId=linkedOjtSemesterId(selectedPeriod);
 const periodSelection={...catalog,filteredPeriods,selectedPeriod,periodId:selectedPeriod?String(selectedPeriod.id):'',semesterId:linkedSemesterId===null?'':String(linkedSemesterId)};
 const {semesterId}=periodSelection;
 const canPublish=!!semesterId&&(selectedPeriod?.status==='ACTIVE'||selectedPeriod?.status==='CLOSED');
 const [busy,setBusy]=useState(false);
 const [publishBusy,setPublishBusy]=useState(false);
 const [limit,setLimit]=useState(10);
 const results=usePaged((page,signal)=>listOjtResults({ojtSemesterId:Number(semesterId),page,limit},signal).then(r=>r.data),`${semesterId}:${limit}`,!!semesterId&&tab==='results');
 const scoreColumns=resultScoreColumns(results.data.items);
 useQhdnCacheRefresh(['/ojt-results:'],results.reload,300);
 const run=async(work:()=>Promise<unknown>,success:string)=>{
  if(busy||publishBusy||!semesterId)return;
  setBusy(true);
  try{await work();notifyQhdn(success);}catch(e){notifyQhdn(errorMessage(e),'error');}finally{setBusy(false);}
 };
 const exportScoreReport=()=>run(()=>downloadFile(()=>exportOjtResults(Number(semesterId),'csv'),`ojt-score-report-${semesterId}.csv`),'Đã tải báo cáo điểm sinh viên.');
 useEffect(()=>{setPublishTarget(null);setCertificateTarget(null);},[semesterId,canPublish]);
 const openPublishAll=()=>setPublishTarget({semesterId});
 const openPublishOne=(evaluationId:number,studentName:string)=>setPublishTarget({semesterId,evaluationIds:[evaluationId],studentName});
 const confirmPublish=async()=>{
  if(!publishTarget||!canPublish||publishTarget.semesterId!==semesterId||publishBusy)return;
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
   setPublishTarget(null);
   results.reload();
  }catch(e){notifyQhdn(errorMessage(e),'error');setPublishTarget(null);}finally{setPublishBusy(false);}
 };
 return <div className="qhdn-page qhdn-page--warm">
  <QhdnPageHeader title="Báo cáo OJT" description="Theo dõi điểm đánh giá doanh nghiệp, công bố trực tiếp cho sinh viên và xuất báo cáo điểm sinh viên theo học kỳ."/>
  <section className="qhdn-page-panel">
   <div role="tablist" aria-label="Nội dung báo cáo" className="qhdn-page-tabs">
    {([['results','Kết quả đánh giá'],['reports','Xuất báo cáo điểm']] as const).map(([id,label])=><button key={id} id={`report-tab-${id}`} role="tab" aria-selected={tab===id} aria-controls={`report-panel-${id}`} type="button" disabled={busy||publishBusy} onClick={()=>setTab(id)}>{label}</button>)}
   </div>
   <div className="qhdn-page-toolbar">
    <div className="grid max-w-3xl items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)]">
    <AcademicPeriodFilter selection={periodSelection} disabled={busy||publishBusy||!!publishTarget} layout="grid" controlClassName="qhdn-page-field" />
    <label className="flex flex-col gap-1.5 text-xs font-semibold text-[var(--ojt-muted)]">Trạng thái kỳ OJT
     <select aria-label="Lọc trạng thái kỳ OJT" className="qhdn-page-field" value={periodStatusFilter} disabled={busy||publishBusy||catalog.loading||!!publishTarget} onChange={event=>setPeriodStatusFilter(event.target.value as PeriodStatusFilter)}>
      <option value="ALL">Tất cả trạng thái</option>
      <option value="ACTIVE">Đang diễn ra</option>
      <option value="PLANNED">Dự kiến</option>
      <option value="CLOSED">Đã đóng</option>
     </select>
    </label>
    </div>
   </div>
   {catalog.error&&<div className="px-5 pt-4"><Notice>{catalog.error}</Notice></div>}
   <div id={`report-panel-${tab}`} role="tabpanel" aria-labelledby={`report-tab-${tab}`}>
    {tab==='results'?<>
     <div className="qhdn-page-section-heading">
      <div>
       <h2 className="font-semibold text-[var(--ojt-ink)]">Kết quả OJT</h2>
       <p className="mt-1 text-xs text-[var(--ojt-muted)]">{results.busy?'Đang tải dữ liệu…':`${results.data.total} kết quả trong học kỳ đã chọn`}</p>
       {semesterId&&selectedPeriod?.status==='PLANNED'&&<p className="mt-1 text-xs text-[var(--ojt-muted)]">Có thể công bố điểm khi kỳ OJT bắt đầu.</p>}
      </div>
      <button type="button" className="qhdn-page-button qhdn-page-primary" disabled={busy||publishBusy||results.busy||!canPublish||!results.data.total} onClick={openPublishAll}>
       <Send size={14} aria-hidden="true" />{publishBusy?'Đang công bố…':'Công bố hàng loạt'}
      </button>
     </div>
     {results.error?<div className="px-5 pb-5"><Notice>{results.error}</Notice></div>:<Table regionLabel="Bảng kết quả đánh giá OJT" align="center" leftAlignedHeaders={['Sinh viên']} headers={['STT','Sinh viên','Doanh nghiệp',...scoreColumns.map(scoreLabel),'Điểm tổng','Kết quả','Nhận xét','Trạng thái','Chứng chỉ','Thao tác']}>
      {results.busy?<tr><td colSpan={9+scoreColumns.length} className="h-40 text-center text-[var(--ojt-muted)]" role="status">Đang tải kết quả…</td></tr>:!results.data.items.length?<tr><td colSpan={9+scoreColumns.length}><div className="flex min-h-48 flex-col items-center justify-center gap-2 text-[var(--ojt-muted)]"><Inbox size={30} strokeWidth={1.5}/><p className="text-sm text-[var(--ojt-muted)]">{!semesterId?'Chưa có kỳ OJT phù hợp với bộ lọc.':'Chưa có điểm đánh giá doanh nghiệp trong học kỳ này.'}</p></div></td></tr>:results.data.items.map((result,index)=>{
       const published = result.publishedToStudent || result.status === 'PUBLISHED';
       const comment = result.comments?.trim();
       return <tr key={result.evaluationId??result.id} className="hover:bg-[var(--ojt-paper)]"><td className="text-center tabular-nums text-[var(--ojt-muted)]">{(results.page-1)*results.data.limit+index+1}</td><td className="text-left"><p className="whitespace-nowrap font-medium text-[var(--ojt-ink)]">{result.fullName||'—'}</p><p className="mt-0.5 text-xs text-[var(--ojt-muted)]">{result.studentCode}</p></td><td className="text-[var(--ojt-muted)]">{result.enterpriseName||result.company?.name||'—'}</td>{scoreColumns.map(column=><td key={column.id} className='tabular-nums font-semibold'>{resultScore(result,column.id)??'—'}</td>)}<td className='tabular-nums font-bold text-[var(--ojt-accent)]'>{result.overallScore??'—'}</td><OutcomeCell result={result} published={published}/><td>
         {comment ? <button type="button" aria-haspopup="dialog"
           className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap font-medium text-[var(--ojt-accent)] hover:underline"
           onClick={() => setCommentTarget({ name: result.fullName, studentCode: result.studentCode, text: comment })}>
           <MessageSquareText size={15} aria-hidden="true" />
           Xem nhận xét
         </button> : <span className="text-[var(--ojt-muted)]">Chưa có</span>}
        </td>
        <td>
         <span className={'whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium ' + (published ? 'bg-[var(--qhdn-page-success-tint)] text-[var(--qhdn-page-success)]' : 'bg-[var(--ojt-paper)] text-[var(--ojt-muted)]')}>
          {published ? statusLabels.PUBLISHED : statusLabels[result.status] || result.status}
         </span>
        </td>
        <td><button type="button" className="qhdn-page-button whitespace-nowrap !min-h-9 !px-2.5 !py-1.5 !text-xs" disabled={busy||publishBusy||!result.assignmentId} onClick={()=>setCertificateTarget({id:result.assignmentId,name:result.fullName})}>Chứng chỉ</button></td>
        <td>{published ? <button type="button" aria-label="Khóa thao tác công bố" disabled className="inline-flex size-8 cursor-not-allowed items-center justify-center rounded-lg border border-[var(--ojt-line)] bg-[var(--ojt-paper)] text-[var(--ojt-muted)]"><LockKeyhole size={14} aria-hidden="true"/></button>:canPublish&&result.evaluationId?<button type="button" className="qhdn-page-button qhdn-page-primary whitespace-nowrap !min-h-9 !px-2.5 !py-1.5 !text-xs" disabled={busy||publishBusy||results.busy} onClick={()=>{const evaluationId=result.evaluationId;if(evaluationId)openPublishOne(evaluationId,result.fullName);}}>Công bố</button>:<span className="text-xs text-[var(--ojt-muted)]">Chưa có</span>}</td></tr>;
      })}
     </Table>}
     <div className="border-t border-[var(--ojt-line)] px-5 py-4"><Pager page={results.page} total={results.data.total} limit={limit} busy={busy||results.busy} onChange={results.setPage} onLimitChange={size=>{results.setPage(1);setLimit(size);}}/></div>
    </>:<div className="space-y-5 p-5 sm:p-6">
     <div><h2 className="font-semibold text-[var(--ojt-ink)]">Xuất báo cáo điểm sinh viên</h2><p className="mt-1 text-sm text-[var(--ojt-muted)]">Tải danh sách điểm đánh giá OJT của sinh viên trong học kỳ đã chọn.</p></div>
     <div className="flex flex-wrap items-end gap-3"><button type="button" className="qhdn-page-button qhdn-page-primary" disabled={busy||!semesterId} onClick={exportScoreReport}><Download size={16}/>{busy?'Đang xuất…':'Tải báo cáo điểm CSV'}</button></div>
     {!catalog.loading&&!semesterId&&<p className="border-t border-[var(--ojt-line)] pt-4 text-sm text-[var(--ojt-warning)]">Học kỳ này chưa liên kết kỳ OJT. Hãy chọn học kỳ khác để xuất báo cáo.</p>}
    </div>}
   </div>
  </section>
  {commentTarget && <WorkflowModal appearance="enterprise" title="Nhận xét của doanh nghiệp"
    subtitle={[commentTarget.name, commentTarget.studentCode].filter(Boolean).join(' / ') || undefined}
    onClose={() => setCommentTarget(null)}>
   <p className="whitespace-pre-wrap text-sm leading-7 text-[var(--ojt-ink)] [overflow-wrap:anywhere]">{commentTarget.text}</p>
   <div className="enterprise-dialog__actions mt-4">
    <button type="button" className="enterprise-dialog__button" onClick={() => setCommentTarget(null)}>Đóng</button>
   </div>
  </WorkflowModal>}
  {certificateTarget&&<OjtCertificateDialog assignmentId={certificateTarget.id} studentName={certificateTarget.name} onClose={()=>setCertificateTarget(null)} onSaved={notifyQhdn}/>}
  {publishTarget&&<WorkflowModal appearance="enterprise" title="Xác nhận công bố điểm OJT" subtitle="Kiểm tra thông tin trước khi công bố cho sinh viên." busy={publishBusy} onClose={()=>setPublishTarget(null)}>
   <div className="space-y-5" aria-busy={publishBusy}>
    <div className="flex items-start gap-3">
     <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--enterprise-warm)] text-[var(--ojt-menu-accent-ink)]">{publishBusy?<Loader2 size={21} className="motion-safe:animate-spin" aria-hidden="true"/>:<ClipboardCheck size={21} aria-hidden="true"/>}</span>
     <div className="min-w-0">
      <p role="status" className="text-sm font-semibold text-[var(--ojt-menu-accent-ink)]">{publishBusy?'Đang công bố kết quả':'Chuẩn bị xác nhận'}</p>
      <p className="mt-1 text-sm leading-relaxed text-[var(--ojt-muted)]">{publishBusy?'Vui lòng chờ hệ thống xử lý.':'Kết quả sẽ được gửi sau khi bạn bấm Xác nhận công bố.'}</p>
     </div>
    </div>
    <dl className="divide-y divide-[var(--ojt-line)] border-y border-[var(--ojt-line)] text-sm">
     <div className="grid gap-1 py-3 sm:grid-cols-[100px_1fr] sm:gap-4"><dt className="text-[var(--ojt-muted)]">Học kỳ</dt><dd className="break-words font-medium text-[var(--ojt-ink)]">{selectedPeriod?.name}</dd></div>
     <div className="grid gap-1 py-3 sm:grid-cols-[100px_1fr] sm:gap-4"><dt className="text-[var(--ojt-muted)]">Phạm vi</dt><dd className="break-words font-medium text-[var(--ojt-ink)]">{publishTarget.evaluationIds?publishTarget.studentName||'Sinh viên đã chọn':'Toàn bộ kết quả đủ điều kiện trong kỳ OJT'}</dd></div>
    </dl>
    <div>
     <h3 className="text-sm font-semibold text-[var(--ojt-ink)]">Sau khi công bố</h3>
     <ul className="mt-3 space-y-3 text-sm leading-relaxed text-[var(--ojt-muted)]">
      <li className="flex items-start gap-2.5"><Eye size={17} className="mt-0.5 shrink-0 text-[var(--ojt-menu-accent-ink)]" aria-hidden="true"/><span>Sinh viên xem được điểm và nhận xét tại mục <strong className="font-medium text-[var(--ojt-ink)]">Kết quả đánh giá OJT</strong>.</span></li>
      <li className="flex items-start gap-2.5"><Bell size={17} className="mt-0.5 shrink-0 text-[var(--ojt-menu-accent-ink)]" aria-hidden="true"/><span>Sinh viên nhận thông báo trên hệ thống.</span></li>
      <li className="flex items-start gap-2.5"><Mail size={17} className="mt-0.5 shrink-0 text-[var(--ojt-menu-accent-ink)]" aria-hidden="true"/><span>Thông báo qua email sẽ được gửi đến sinh viên có địa chỉ email.</span></li>
     </ul>
    </div>
    {!publishTarget.evaluationIds&&<p className="border-l-2 border-[var(--qhdn-panel-accent)] pl-3 text-xs leading-relaxed text-[var(--ojt-muted)]">Chỉ công bố kết quả đủ điều kiện chưa được công bố trước đó.</p>}
    <div className="flex flex-col-reverse gap-2 border-t border-[var(--ojt-line)] pt-4 sm:flex-row sm:justify-end sm:gap-3">
     <button type="button" className={workflowSecondary} disabled={publishBusy} onClick={()=>setPublishTarget(null)}>Hủy</button>
     <button type="button" className={workflowPrimary} disabled={publishBusy||!canPublish} onClick={confirmPublish}>{publishBusy?<Loader2 size={16} className="motion-safe:animate-spin" aria-hidden="true"/>:<Send size={16} aria-hidden="true"/>}{publishBusy?'Đang công bố…':'Xác nhận công bố'}</button>
    </div>
   </div>
  </WorkflowModal>}
 </div>;
}
