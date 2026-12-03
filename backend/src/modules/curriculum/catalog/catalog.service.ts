import type { PoolClient } from 'pg';
import { transaction } from '../../../database/transaction';
import { inputError as invalid } from '../../../shared/errors';
import { curriculumListFilters } from './curriculum-list.validation';
import { findCurriculumRecord,listCatalog,loadCurriculumRelations } from './curriculum.repository';

export const listCurriculumCatalog = (kind: 'majors' | 'courses' | 'curricula', params: Record<string, unknown>) =>
  listCatalog(kind, curriculumListFilters(kind, params));

export const readCurriculumDetail = (id: number) => readDetail(id);

export async function curriculumRecord(client:PoolClient,id:number) {
 const row=await findCurriculumRecord(client,id);
 if(!row)throw invalid('Curriculum not found.',404,'CURRICULUM_NOT_FOUND');
 return row;
}

export async function detail(client:PoolClient,id:number) {
 const record=await curriculumRecord(client,id);
 return {...record,...await loadCurriculumRelations(client,id)};
}

export function readDetail(id:number) {
 return transaction(client=>detail(client,id),undefined,{isolation:'REPEATABLE READ',readOnly:true,unavailableError:()=>invalid('Database is unavailable.',503)});
}
