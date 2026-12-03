import type { PoolClient } from 'pg';
import { audit } from '../system/audit.repository';
import { invalid } from '../students/student.validation';
import type { Actor, Row } from '../ojt-registration/window.types';
import { configs, type Resource, findCatalogRecord, saveCatalogRecord } from './catalog.repository';

export function api(resource:Resource,r:Row):Row {
  const cfg=configs[resource],out:Row={id:r[cfg.id]};
  for(const [key,col] of Object.entries(cfg.fields)){
    let value=r[col];
    if(key.endsWith('Score')&&value!=null)value=Number(value);
    if(['startDate','endDate'].includes(key)&&value instanceof Date)value=`${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,'0')}-${String(value.getDate()).padStart(2,'0')}`;
    out[key]=value;
  }
  if(resource==='positions'&&r.Occupied!==undefined)out.remainingSlots=Math.max(0,(r.Capacity??0)-r.Occupied);
  for(const key of ['studentCode','fullName','companyName','positionTitle','ojtSemesterId','studentId','companyId','positionId','student','company','position','academicSupervisor','evaluation','result','template','registration','assignment'])if(r[key]!==undefined)out[key]=r[key];
  return out;
}
export async function record(c:PoolClient,resource:Resource,id:number,lock=true):Promise<Row>{
  const cfg=configs[resource],row=(await findCatalogRecord(c, cfg, lock, [id])).rows[0];
  if(!row)throw invalid(`${resource} record not found.`,404,'QHDN_RECORD_NOT_FOUND');return row;
}
export async function persist(c:PoolClient,resource:Resource,values:Row,id?:number):Promise<Row>{
  const cfg=configs[resource],cols=Object.keys(values),args=Object.values(values);
  return (await saveCatalogRecord(c, cfg, cols, args, id, id?[...args,id]:args)).rows[0];
}
export async function log(c:PoolClient,resource:Resource,before:Row|null,after:Row,actor:Actor,action:string,reason:string,extra:Row={}){
  await audit(c,actor.userId,configs[resource].table,after[configs[resource].id],action,before?api(resource,before):null,{...api(resource,after),...extra,actorRole:actor.roleCode,enteredOnBehalf:actor.roleCode==='OJT_COORD'&&['ENTERPRISE_DECISION','SUBMIT_EVALUATION','UPDATE_EVALUATION'].includes(action)},reason);
}
