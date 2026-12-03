import type { PoolClient } from 'pg';
import { inputError as invalid } from '../../shared/errors';
import { findPostRecord,findWindowRecord,hasUnpublishedPosition } from './recruitment.repository';

export async function windowRecord(c: PoolClient, id: number) {
 const row=await findWindowRecord(c,id);
 if(!row)throw invalid('Recruitment window not found.',404,'RECRUITMENT_WINDOW_NOT_FOUND');
 return row;
}

export async function postRecord(c: PoolClient,id:number,companyId:number|null,lock=false) {
 const row=await findPostRecord(c,id,companyId,lock);
 if(!row)throw invalid('Recruitment post not found.',404,'RECRUITMENT_POST_NOT_FOUND');
 return row;
}

export async function assertPublishedPosition(c:PoolClient,positionId:number) {
 if(await hasUnpublishedPosition(c,positionId))throw invalid('The recruitment post has not been published or is closed/expired.',409,'RECRUITMENT_NOT_PUBLISHED');
}
