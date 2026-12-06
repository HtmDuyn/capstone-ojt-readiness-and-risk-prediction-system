import { useState, type ReactNode } from 'react';
import { Award, ClipboardCheck, Download, Eye, FileCheck2, GraduationCap, Star, type LucideIcon } from 'lucide-react';
import { downloadOjtCertificate, getStudentOjtCertificates, type OjtCertificate } from '@/services/ojtCertificateService';
import { OjtCertificatePreviewDialog } from '@/components/common/OjtCertificatePreviewDialog';
import { OjtOutcomeBadge, ojtOutcomeTextColor, PublishedOjtEvaluation } from '@/components/student/PublishedOjtEvaluation';
import { OjtAssessmentStatus } from '@/components/student/ojt-risk/OjtAssessmentStatus';
import { friendlyErrorMessage } from '@/utils/shared/friendlyError';
import { notifyStudent } from '@/utils/student/studentToast';
import { useStudentPortal } from '@/contexts/StudentPortalContext';
import { useStudentResource } from '@/hooks/student/useStudentResource';
import { useStudentRisk } from '@/hooks/student/useStudentRisk';
import { getOjtResults } from '@/services/studentService';
import {
  buttonClass,
  dateText,
  Empty,
  Pagination,
  ResourceState,
  StudentPage,
} from '@/components/student/PortalUI';

function OverviewCard({ label, icon: Icon, children }: { label: string; icon: LucideIcon; children: ReactNode }) {
  return <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600"><Icon size={21} aria-hidden="true" /></span>
    <div className="min-w-0">
      <p className="mb-1 text-xs font-medium text-slate-500">{label}</p>
      {children}
    </div>
  </div>;
}

function ResultsContent() {
  const { profile, semesterId, revision } = useStudentPortal();
  const academic = useStudentRisk();
  const { data: assessment } = academic;
  const academicOjt = assessment?.ojtProgress;
  const academicResult = academicOjt?.status === 'PASSED' || academicOjt?.status === 'FAILED' ? academicOjt : null;
  const [page, setPage] = useState(1);
  const [downloadingCertificate, setDownloadingCertificate] = useState<number|null>(null);
  const [viewingCertificate, setViewingCertificate] = useState<OjtCertificate|null>(null);
  const key = profile!.id + ':' + semesterId + ':' + revision;
  const firstPage = useStudentResource(semesterId ? 'ojt-results:' + key + ':1' : null, signal =>
    getOjtResults(semesterId!, 1, signal),
  );
  const laterPage = useStudentResource(semesterId && page > 1 ? 'ojt-results:' + key + ':' + page : null, signal =>
    getOjtResults(semesterId!, page, signal),
  );
  const list = page === 1 ? firstPage : laterPage;
  const items = list.data?.items ?? [];
  const certificates = useStudentResource(semesterId ? 'ojt-certificates:' + key : null,
    signal => getStudentOjtCertificates(semesterId!, signal));
  const latestPublished = firstPage.data?.items[0];
  const score = academicResult ? academicResult.score : latestPublished?.overallScore;
  const outcome = academicResult ? academicResult.status : latestPublished?.outcome;
  const publishedTotal = firstPage.data?.total ?? 0;
  const resultCount = publishedTotal + (academicResult ? 1 : 0);
  return (
    <>
      <div className="w-full min-w-0 space-y-5">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Tổng quan kết quả OJT">
        <OverviewCard label="Kết quả OJT" icon={GraduationCap}>
          <strong className="text-xl tabular-nums text-slate-900">{academic.loading || firstPage.loading ? '—' : resultCount}</strong>
        </OverviewCard>
        <OverviewCard label="Điểm OJT" icon={Star}>
          <strong className={`text-xl tabular-nums ${ojtOutcomeTextColor(outcome)}`}>{score == null ? '—' : score.toFixed(2)}</strong>
          {score != null && <span className="ml-1 text-xs font-medium text-slate-500">/10</span>}
        </OverviewCard>
        <OverviewCard label="Trạng thái OJT" icon={ClipboardCheck}>
          {outcome === 'PASSED' || outcome === 'FAILED'
            ? <OjtOutcomeBadge outcome={outcome} />
            : <p className="text-sm font-semibold text-slate-700">{academicOjt?.label ?? '—'}</p>}
        </OverviewCard>
        <OverviewCard label="Chứng chỉ OJT" icon={Award}>
          <strong className="text-xl tabular-nums text-slate-900">{certificates.loading ? '—' : certificates.data?.length ?? 0}</strong>
        </OverviewCard>
      </section>
      <section aria-labelledby="ojt-results-heading" className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-orange-50/50 px-5 py-5 sm:px-6">
          <h2 id="ojt-results-heading" className="text-lg font-bold text-slate-900">Kết quả OJT</h2>
        </div>
        <div className="space-y-4 p-5 sm:p-6">
        <ResourceState loading={academic.loading} error={academic.error} retry={academic.reload} />
        <ResourceState
          loading={list.loading}
          error={list.error}
          retry={list.reload}
        />
        <>
            {page === 1 && academicResult && <PublishedOjtEvaluation academicResult={academicResult} />}
            {page === 1 && assessment && academicOjt && !academicResult && !publishedTotal &&
              <OjtAssessmentStatus assessment={assessment} showResultsLink={false} />}
            {items.map(result => <PublishedOjtEvaluation key={result.id} result={result}/>)}
            {!academic.loading && !academic.error && !list.loading && !list.error && !academicOjt && !items.length && <Empty>Chưa có kết quả OJT.</Empty>}
            {(list.data?.total ?? 0) > 20 && <Pagination
              page={page}
              total={list.data?.total ?? 0}
              onChange={(value) => {
                setPage(value);
              }}
              disabled={list.loading || !semesterId}
            />}
          </>
        </div>
      </section>
      <section aria-labelledby="ojt-certificates-heading" className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-gradient-to-r from-blue-50/70 to-white px-5 py-4 sm:px-6"><div><p className="text-xs font-bold uppercase tracking-[0.12em] text-blue-700">Minh chứng hoàn thành</p><h2 id="ojt-certificates-heading" className="mt-1 flex items-center gap-2 text-base font-bold text-slate-900"><FileCheck2 size={19} className="text-blue-600" aria-hidden="true" />Chứng chỉ hoàn thành OJT</h2></div>{!certificates.loading && !certificates.error && <span className={'rounded-full px-3 py-1.5 text-xs font-semibold ' + (certificates.data?.length ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500')}>{certificates.data?.length ? `${certificates.data.length} chứng chỉ` : 'Chưa có chứng chỉ'}</span>}</div>
        <div className="space-y-3 p-5 sm:p-6">
        <ResourceState loading={certificates.loading} error={certificates.error} retry={certificates.reload}/>
        {!!certificates.data?.length&&<ul className="divide-y divide-slate-100">{certificates.data.map(certificate=><li key={certificate.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/50 px-4 py-4 first:mt-0">
          <div className="flex min-w-0 items-start gap-3"><FileCheck2 size={20} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true"/><div className="min-w-0"><p className="break-all text-sm font-semibold text-slate-900">{certificate.fileName}</p><p className="mt-1 text-xs text-slate-500">{[certificate.enterpriseName, certificate.semesterName, dateText(certificate.uploadedAt)].filter(Boolean).join(' · ')}</p></div></div>
          <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:border-orange-200 hover:bg-orange-50 hover:text-orange-700" onClick={()=>setViewingCertificate(certificate)}><Eye size={15}/>Xem chứng chỉ</button>
          <button type="button" disabled={downloadingCertificate!==null} className={buttonClass+' inline-flex items-center gap-2'} onClick={async()=>{
            if(downloadingCertificate!==null)return;
            setDownloadingCertificate(certificate.id);
            try{
              await downloadOjtCertificate(certificate,true);
              notifyStudent('Đã tải chứng chỉ OJT.');
            }catch(e){notifyStudent(friendlyErrorMessage(e,'Không tải được chứng chỉ.'),'error');}
            finally{setDownloadingCertificate(null);}
          }}><Download size={15}/>{downloadingCertificate===certificate.id?'Đang tải…':'Tải về'}</button>
          </div>
        </li>)}</ul>}
        {!certificates.loading&&!certificates.error&&!certificates.data?.length&&<Empty>Chưa có chứng chỉ được công bố{semesterId ? ' cho kỳ OJT này' : ''}.</Empty>}
        </div>
      </section>
      </div>
      {viewingCertificate&&<OjtCertificatePreviewDialog key={viewingCertificate.id} certificate={viewingCertificate} student onClose={()=>setViewingCertificate(null)}/>}
    </>
  );
}
export const StudentEvaluationResults = () => {
  const { profile, semesterId, loading } = useStudentPortal();
  return (
    <StudentPage
      title="Kết quả OJT"
      description="Theo dõi điểm, trạng thái và chứng chỉ OJT."
      needsSemester={false}
    >
      {!loading && profile && (
        <ResultsContent key={profile.id + ':' + semesterId} />
      )}
    </StudentPage>
  );
};
export default StudentEvaluationResults;
