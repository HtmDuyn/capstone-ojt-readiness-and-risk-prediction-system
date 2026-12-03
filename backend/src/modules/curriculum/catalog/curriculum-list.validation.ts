import { pagination } from '../../../shared/validation/pagination';
import { enumValue,positiveId,requiredText } from '../../../shared/validation/primitives';

export type CurriculumListFilters = { pagination: ReturnType<typeof pagination>; search?: string; status?: string; majorId?: number; parentMajorId?: number };

export function curriculumListFilters(kind:'majors'|'courses'|'curricula', params:Record<string,unknown>):CurriculumListFilters {
 const allowed=kind==='curricula'?['search','status','majorId']:kind==='majors'?['search','parentMajorId']:['search'];
 const result:CurriculumListFilters={pagination:pagination(params,allowed)};
 if(params.search!==undefined)result.search=requiredText(params.search,'search',100);
 for(const key of ['status','majorId','parentMajorId'] as const)if(params[key]!==undefined){
  if(key==='status')result.status=enumValue(params.status,['DRAFT','PUBLISHED'],'status');
  else result[key]=positiveId(params[key],key);
 }
 return result;
}
