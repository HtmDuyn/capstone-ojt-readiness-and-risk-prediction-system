import { readTransaction } from '../../../database/read-transaction';
import type { Actor } from "../../../shared/actor.types";
import { inputError as invalid } from '../../../shared/errors';
import { pagination } from '../../../shared/validation/pagination';
import { enumValue,positiveId,requiredText } from '../../../shared/validation/primitives';
import { enterpriseScope } from '../../enterprise-access/enterprise-access.service';
import { enrichListRows } from '../../list-context/list-context.repository';
import type { Row } from "../../ojt-registration/windows/window.types";
import type { InternshipFilters } from './internship.repository';
import * as internshipRepo from './internship.repository';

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
    const {items,total}=await internshipRepo.internshipPage(c,companyId,filters,hasPagination?page:undefined);
    return {
      items:await enrichListRows(c,items),
      total,
      page:hasPagination?page.page:1,
      limit:hasPagination?page.limit:Math.max(total,1),
    };
  });
}

export async function enterpriseGradingPeriods(actor: Actor) {
  return readTransaction(async c => {
    const companyId = await enterpriseScope(c, actor);
    if (companyId === null) throw invalid('Enterprise role required.', 403, 'FORBIDDEN');
    return internshipRepo.gradingPeriods(c, companyId);
  });
}
