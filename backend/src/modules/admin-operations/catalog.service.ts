import type { PoolClient } from 'pg';
import { inputError as invalid } from '../../shared/errors';
import { pagination } from '../../shared/validation/pagination';
import { enumValue,inputObject,optionalText,positiveId,requiredText } from '../../shared/validation/primitives';
import { academicTransaction } from '../academic/academic-transaction.service';
import { audit } from '../system/audit.repository';
import { apiRow,catalogs,findCatalogPage,findDetail,findRecord,write,type Catalog,type Row } from './admin.repository';

export async function record(c:PoolClient,config:Catalog,id:number,includeDeleted=false) {
 const row=await findRecord(c,config,id,includeDeleted);
 if(!row)throw invalid('Record not found.',404,'NOT_FOUND');
 return row;
}

export async function detail(config:Catalog,id:number) {
 const row=await findDetail(config,id);
 if(!row)throw invalid('Record not found.',404,'NOT_FOUND');
 return row;
}

const email=(v:unknown)=>{const s=optionalText(v,'contactEmail',100);if(s&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))throw invalid('Invalid contact email.');return s;};

export async function saveCompany(body:unknown,actor:number,id?:number) {
 const b=inputObject(body,['code','name','address','industry','contactPersonName','contactPhone','contactEmail','status']);
 return academicTransaction(async c=>{
  const old=id?await record(c,catalogs.companies,id):null;
  const r={...(old?apiRow(catalogs.companies,old):{}),...b};
  const values={EnterpriseCode:requiredText(r.code,'code',20).toUpperCase(),Name:requiredText(r.name,'name',200),Address:optionalText(r.address,'address',300),Industry:optionalText(r.industry,'industry',100),ContactPersonName:optionalText(r.contactPersonName,'contactPersonName',100),ContactPhone:optionalText(r.contactPhone,'contactPhone',20),ContactEmail:email(r.contactEmail),Status:enumValue(r.status??'ACTIVE',['ACTIVE','INACTIVE'],'status')};
  const row=await write(c,catalogs.companies,values,id);await audit(c,actor,'Enterprises',row.EnterpriseID,id?'UPDATE':'CREATE',old,row);return apiRow(catalogs.companies,row);
 });
}

export async function listCatalog(config:Catalog,params:Row) {
 const p=pagination(params,['search',...Object.keys(config.filters)]);
 if(p.offset>2147483647)throw invalid('Pagination exceeds allowed range.');
 const filters:Row={};
 if(params.search!==undefined)filters.search=requiredText(params.search,'search',100);
 for(const key of Object.keys(config.filters))if(params[key]!==undefined)filters[key]=key.endsWith('Id')?positiveId(params[key],key):requiredText(params[key],key,30);
 return findCatalogPage(config,filters,p);
}
