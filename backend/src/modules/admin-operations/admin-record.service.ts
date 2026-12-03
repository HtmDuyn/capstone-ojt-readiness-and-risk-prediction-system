import type { PoolClient } from 'pg';
import { invalid } from '../students/student.validation';
import { findRecord, findDetail, type Catalog } from './admin.repository';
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
