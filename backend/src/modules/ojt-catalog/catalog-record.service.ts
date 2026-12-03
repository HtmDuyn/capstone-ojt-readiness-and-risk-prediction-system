import type { PoolClient } from 'pg';
import type { Actor } from '../../shared/actor.types';
import { inputError as invalid } from '../../shared/errors';
import type { Row } from '../ojt-registration/windows/window.types';
import { audit } from '../system/audit.repository';
import { api } from './catalog.mapper';
import { configs,findCatalogRecord,saveCatalogRecord,type Resource } from './catalog.repository';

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
