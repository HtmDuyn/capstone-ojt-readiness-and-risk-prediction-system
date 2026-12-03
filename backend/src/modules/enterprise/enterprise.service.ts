import * as enterpriseRepo from './enterprise.repository';
import { decryptCv } from '../student-portal/cv.service';
import { postApi } from '../recruitment/recruitment.mapper';
import { enrichListRows } from '../list-context/list-context.repository';
import { readTransaction } from '../../database/read-transaction';
import { api } from '../ojt-catalog/catalog-record.service';
import { enterpriseScope } from '../enterprise-access/enterprise-access.service';
import { invalid, pagination, positiveId, requiredText, enumValue } from '../students/student.validation';
import type { Actor, Row } from '../ojt-registration/window.service';
import type { CandidateFilters, InternshipFilters } from './enterprise.repository';










// Resolve the submitted file through the candidate, never through a client-supplied
// student/file ID or the student's current CV (which may have changed since applying).
export async function enterpriseCandidateCV(candidateId: number, actor: Actor) {
  return readTransaction(async c => {
    const companyId = await enterpriseScope(c, actor);
    if (companyId === null) throw invalid('Enterprise role required.', 403, 'FORBIDDEN');
    const file = await enterpriseRepo.candidateCV(c,candidateId,companyId);
    if (!file || (!file.Content && !file.EncryptedContent))
      throw invalid('Không tìm thấy CV đã gửi cho doanh nghiệp trong hồ sơ này.', 404, 'CV_NOT_FOUND');
    return { FileName: file.FileName, Content: file.Content ?? decryptCv(file.EncryptedContent) };
  });
}

export async function enterpriseProfile(actor: Actor) {
  return readTransaction(async c => {
    const companyId = await enterpriseScope(c, actor);
    const company = await enterpriseRepo.companyRecord(c,companyId);
    const summary=await enterpriseRepo.companySummary(c,companyId);
    return {...api('companies', company),summary:{scope:'ALL_SEMESTERS',...summary}};
  });
}

// Return only the company's latest introduction for each application.



export async function dashboardCandidates(actor: Actor) {
  return readTransaction(async c => {
    const companyId = await enterpriseScope(c, actor);
    const summary=await enterpriseRepo.dashboardCandidateSummary(c,companyId);
    return summary;
  });
}

export async function enterpriseCandidates(params: Row, actor: Actor) {
  const hasPagination = params.page !== undefined || params.limit !== undefined;
  const page = pagination(params,['studentId','candidateId','academicYearId','ojtSemesterId','ojtSemesterIds','positionId','decision','search','roundId']);
  if(page.offset>2147483647)throw invalid('Pagination exceeds allowed range.');
  const id=params.candidateId===undefined?undefined:positiveId(params.candidateId,'candidateId');
  return readTransaction(async c => {
    const companyId = await enterpriseScope(c,actor);
    if(companyId===null)throw invalid('Enterprise role required.',403,'FORBIDDEN');
    const filters: CandidateFilters = { candidateId:id };
    if(params.studentId!==undefined)filters.studentId=positiveId(params.studentId,'studentId');
    if(params.academicYearId!==undefined)filters.academicYearId=positiveId(params.academicYearId,'academicYearId');
    if(params.ojtSemesterIds!==undefined){
      if(typeof params.ojtSemesterIds!=='string')throw invalid('ojtSemesterIds must be a comma-separated list.');
      const semesterIds=params.ojtSemesterIds.split(',').map((value:string)=>positiveId(value,'ojtSemesterIds'));
      if(!semesterIds.length||semesterIds.length>100)throw invalid('ojtSemesterIds must contain 1–100 IDs.');
      filters.ojtSemesterIds=semesterIds;
    }
    if(params.ojtSemesterId!==undefined)filters.ojtSemesterId=positiveId(params.ojtSemesterId,'ojtSemesterId');
    if(params.positionId!==undefined)filters.positionId=positiveId(params.positionId,'positionId');
    if(params.decision!==undefined)filters.decision=enumValue(params.decision,['PENDING','ACCEPTED','REJECTED'],'decision') as CandidateFilters['decision'];
    if(params.search!==undefined)filters.search=requiredText(params.search,'search',100);
    if(params.roundId!==undefined)filters.roundId=params.roundId==='unlinked'?'unlinked':positiveId(params.roundId,'roundId');
    const rows=await enterpriseRepo.candidateRows(c,companyId,filters,hasPagination?page:undefined);
    const { matchingTotal: total, roundOptions: rounds } = rows[0];
    const items = rows.flatMap(({ matchingTotal, roundOptions, ...item }) => item.id === null ? [] : [item]);
    const postIds=[...new Set(items.map(row=>row.jobApplication?.postId).filter(id=>Number.isSafeInteger(id)&&id>0))];
    const posts=await enterpriseRepo.postsByIds(c,postIds,companyId);
    const details=await enrichListRows(c,posts.map(postApi));
    const postMap=new Map(details.map(post=>[post.id,post]));
    const candidates=items.map(row=>({...row,recruitmentPost:postMap.get(row.jobApplication?.postId)??null}));
    return {
      items:await enrichListRows(c,candidates),
      total,
      page:hasPagination?page.page:1,
      limit:hasPagination?page.limit:Math.max(total,1),
      rounds,
    };
  });
}

export async function enterpriseCandidatePeriods(actor: Actor) {
  return readTransaction(async c => {
    const companyId = await enterpriseScope(c,actor);
    if(companyId===null)throw invalid('Enterprise role required.',403,'FORBIDDEN');
    return enterpriseRepo.candidatePeriods(c,companyId);
  });
}

export async function enterpriseInternships(params: Row, actor: Actor) {
  const hasPagination = params.page !== undefined || params.limit !== undefined;
  const page = pagination(params,['studentId','internshipId','ojtSemesterId','positionId','status','search']);
  return readTransaction(async c => {
    const companyId = await enterpriseScope(c,actor);
    if(companyId===null)throw invalid('Enterprise role required.',403,'FORBIDDEN');
    const filters: InternshipFilters = {};
    if(params.studentId!==undefined)filters.studentId=positiveId(params.studentId,'studentId');
    if(params.internshipId!==undefined)filters.internshipId=positiveId(params.internshipId,'internshipId');
    if(params.ojtSemesterId!==undefined)filters.ojtSemesterId=positiveId(params.ojtSemesterId,'ojtSemesterId');
    if(params.positionId!==undefined)filters.positionId=positiveId(params.positionId,'positionId');
    if(params.status!==undefined)filters.status=enumValue(params.status,['ASSIGNED','ACTIVE','IN_PROGRESS','COMPLETED','CANCELLED','CANCELED','FAILED'],'status') as InternshipFilters['status'];
    if(params.search!==undefined)filters.search=requiredText(params.search,'search',100);
    const {items,total}=await enterpriseRepo.internshipPage(c,companyId,filters,hasPagination?page:undefined);
    return {
      items:await enrichListRows(c,items),
      total,
      page:hasPagination?page.page:1,
      limit:hasPagination?page.limit:Math.max(total,1),
    };
  });
}
