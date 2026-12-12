import { readTransaction } from '../../database/read-transaction';
import type { Actor } from '../../shared/actor.types';
import { inputError as invalid } from '../../shared/errors';
import { pagination } from '../../shared/validation/pagination';
import { enumValue,positiveId,requiredText } from '../../shared/validation/primitives';
import { enrichListRows } from '../list-context/list-context.repository';
import type { Row } from '../ojt-registration/windows/window.types';
import { api } from './catalog.mapper';
import { configs,countCatalogHistory,countCoordinationChain,findCatalogHistory,findCatalogRows,findCompanyProfile,findCompanyRepresentatives,findCoordinationChain,type Resource } from './catalog.repository';
import { staff } from './staff.policy';
export { configs,type Resource } from './catalog.repository';

export async function companyProfile(companyId: number, actor: Actor) {
  staff(actor);
  return readTransaction(async client => {
    const { rows: [company] } = await findCompanyProfile(client, [companyId]);
    if (!company) throw invalid('Không tìm thấy hồ sơ doanh nghiệp.', 404, 'QHDN_RECORD_NOT_FOUND');
    const { rows: representatives } = await findCompanyRepresentatives(client, [companyId]);
    return { ...api('companies', company), representatives };
  });
}

export async function list(resource:Resource,params:Row,actor:Actor){
  staff(actor);
  const exactKey=resource==='companies'?'companyId':resource==='positions'?'positionId':resource==='assignments'?'assignmentId':resource==='coordinations'?'coordinationId':'evaluationId';
  const allowed=resource==='companies'?['search','status','companyId','activityAcademicPeriodId','activityAcademicYearId']:resource==='positions'?['search','status','companyId','positionId','ojtSemesterId']:['search','status','companyId','ojtSemesterId','studentId','positionId',...(resource==='coordinations'?['registrationId','decision','coordinationId']:resource==='evaluations'?['assignmentId','templateId','evaluationId']:['assignmentId'])];
  const p=pagination(params,[...allowed,...(exactKey?['historyPage','historyLimit']:[]),...(resource==='coordinations'?['coordinationPage','coordinationLimit']:[])]);if(p.offset>2147483647)throw invalid('Pagination exceeds allowed range.');
  const historyPaging=pagination({page:params.historyPage,limit:params.historyLimit},[]);
  if(historyPaging.offset>2147483647)throw invalid('History pagination exceeds allowed range.');
  if((params.historyPage!==undefined||params.historyLimit!==undefined)&&(!exactKey||params[exactKey]===undefined))throw invalid('Select one record by ID before paging its history.');
  if((params.coordinationPage!==undefined||params.coordinationLimit!==undefined)&&params.coordinationId===undefined)throw invalid('Select coordinationId before paging the coordination chain.');
  const chainPaging=pagination({page:params.coordinationPage,limit:params.coordinationLimit},[]);
  if(chainPaging.offset>2147483647)throw invalid('Coordination pagination exceeds allowed range.');
  if(params.status!==undefined&&params.decision!==undefined&&params.status!==params.decision)throw invalid('status conflicts with decision.');
  const validated:Row={...params};
  for(const key of ['companyId','positionId','ojtSemesterId','studentId','registrationId','assignmentId','coordinationId','evaluationId','templateId','activityAcademicPeriodId','activityAcademicYearId'])if(params[key]!==undefined)validated[key]=positiveId(params[key],key);
  if(params.search!==undefined)validated.search=requiredText(params.search,'search',100);
  const states=resource==='companies'?['ACTIVE','INACTIVE']:resource==='positions'?['OPEN','CLOSED']:resource==='assignments'?['ASSIGNED','ACTIVE','IN_PROGRESS','COMPLETED','CANCELLED','CANCELED','FAILED']:resource==='evaluations'?['SUBMITTED']:['PENDING','ACCEPTED','REJECTED'];
  if(params.status!==undefined||params.decision!==undefined){const value=resource==='evaluations'?requiredText(params.status,'status',20):enumValue(params.decision??params.status,states,'status');validated.status=value;validated.decision=value;}
  return readTransaction(async c=>{
    const {count,rows}=await findCatalogRows(c,resource,validated,exactKey,p);
    const items=rows.map(r=>api(resource,r));
    if(exactKey&&params[exactKey]!==undefined)for(const item of items){
      const historyTotal=(await countCatalogHistory(c, [configs[resource].table,item.id])).rows[0].n;
      item.history=(await findCatalogHistory(c, [configs[resource].table,item.id,historyPaging.limit,historyPaging.offset])).rows;
      item.historyPagination={total:historyTotal,page:historyPaging.page,limit:historyPaging.limit};
      if(resource==='coordinations') {
        const registrationId=item.registrationId;
        const chainTotal=(await countCoordinationChain(c, [registrationId])).rows[0].n;
        item.coordinationHistory=(await findCoordinationChain(c, [registrationId,chainPaging.limit,chainPaging.offset])).rows.map(row=>api('coordinations',row));
        item.coordinationHistoryPagination={total:chainTotal,page:chainPaging.page,limit:chainPaging.limit};
      }
    }
    return {items:await enrichListRows(c,items),total:count,page:p.page,limit:p.limit};
  });
}
