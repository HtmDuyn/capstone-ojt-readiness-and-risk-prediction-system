import { inputError as invalid } from '../../../shared/errors';
import { pagination } from '../../../shared/validation/pagination';
import { enrichListRows } from '../../list-context/list-context.repository';
import type { Row } from '../../student-portal/student-context.service';
import { academicTransaction } from '../academic-transaction.service';
import * as semesterRepo from './semester.repository';

export async function semesters(params:Row,id?:number){
  const p=pagination(params,[]);
  const data=await academicTransaction(async c=>{
    const total=await semesterRepo.semesterCount(c,id??null);
    if(id&&!total)throw invalid('OJT semester not found.',404,'OJT_SEMESTER_NOT_FOUND');
    const rows=await semesterRepo.semesterPage(c,id??null,id?1:p.limit,id?0:p.offset);
    return {items:await enrichListRows(c,rows),total,page:p.page,limit:p.limit};
  });
  return id?data.items[0]:data;
}
