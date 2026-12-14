import { readTransaction } from '../../../database/read-transaction';
import type { Actor } from "../../../shared/actor.types";
import { inputError as invalid } from '../../../shared/errors';
import { pagination } from '../../../shared/validation/pagination';
import { enumValue,positiveId,requiredText } from '../../../shared/validation/primitives';
import { enterpriseScope } from '../../enterprise-access/enterprise-access.service';
import { enrichListRows } from '../../list-context/list-context.repository';
import type { Row } from "../../ojt-registration/windows/window.types";
import { postApi } from '../../recruitment/recruitment.mapper';
import { decryptCv } from '../../student-portal/cv/cv.service';
import type { CandidateFilters } from './enterprise.repository';
import * as enterpriseRepo from './enterprise.repository';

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
  const page = pagination(params,['studentId','candidateId','academicYearId','ojtSemesterId','ojtSemesterIds','positionId','decision','search','roundId','plannedInternship']);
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
    if(params.plannedInternship!==undefined)filters.plannedInternship=enumValue(params.plannedInternship,['true','false'],'plannedInternship')==='true';
    const rows=await enterpriseRepo.candidateRows(c,companyId,filters,hasPagination?page:undefined);
    const { matchingTotal: total, roundOptions: rounds, candidateSummary: summary } = rows[0];
    const items = rows.flatMap(({ matchingTotal, roundOptions, candidateSummary, ...item }) => item.id === null ? [] : [item]);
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
      summary,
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
