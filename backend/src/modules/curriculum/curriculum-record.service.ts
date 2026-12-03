import type { PoolClient } from 'pg';
import { transaction } from '../../database/transaction';
import { invalid } from '../students/student.validation';
import { findCurriculumRecord, loadCurriculumRelations } from './curriculum.repository';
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
