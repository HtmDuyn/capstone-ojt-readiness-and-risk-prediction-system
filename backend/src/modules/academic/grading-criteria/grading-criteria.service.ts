import type { PoolClient } from 'pg';
import { inputError as invalid } from '../../../shared/errors';
import { inputObject,positiveId,requiredText,score } from '../../../shared/validation/primitives';
import { assertScope } from '../../enterprise-access/enterprise-access.service';
import { academicTransaction } from '../academic-transaction.service';
import * as criteriaRepo from './grading-criteria.repository';

type Criterion = { key: string; label: string; weight: number };

type Row = Record<string, any>;

function validateCriteria(value: unknown): Criterion[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 20) throw invalid('Cần từ 1 đến 20 tiêu chí chấm điểm.');
  const items = value.map((raw, index) => {
    const item = inputObject(raw, ['key', 'label', 'weight']);
    const label = requiredText(item.label, `criteria[${index}].label`, 120);
    const weight = score(item.weight, 100, `criteria[${index}].weight`);
    if (weight === null || weight <= 0) throw invalid('Tỷ lệ mỗi tiêu chí phải lớn hơn 0 và không quá 100.');
    const key = item.key === undefined ? `criterion_${index + 1}` : requiredText(item.key, `criteria[${index}].key`, 40);
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(key)) throw invalid('Mã tiêu chí chỉ được chứa chữ, số, dấu gạch ngang và gạch dưới.');
    return { key, label, weight };
  });
  if (new Set(items.map(item => item.key)).size !== items.length) throw invalid('Mã tiêu chí không được trùng nhau.');
  if (Math.round(items.reduce((sum, item) => sum + item.weight, 0) * 100) !== 10000) throw invalid('Tổng tỷ lệ các tiêu chí phải bằng đúng 100%.');
  return items;
}

export function validateCriteriaPayload(value: unknown): Record<string,number|null> {
  if(!value||typeof value!=='object'||Array.isArray(value))throw invalid('scoreDetails must be an object.');
  return Object.fromEntries(Object.entries(value as Row).map(([key,raw])=>{
    if(!/^[A-Za-z0-9_-]{1,40}$/.test(key))throw invalid('Invalid scoreDetails key.');
    return [key,score(raw,10,`scoreDetails.${key}`)];
  }));
}

const api = (r: Row) => ({ id:r.TemplateID as number, ojtSemesterId:r.OJTSemesterID as number|null, effectiveFrom:r.EffectiveFrom, effectiveAt:r.PublishedAt??null, name:r.Name as string, criteria:r.Criteria as Criterion[], version:r.Version as number, status:r.Status, createdBy:r.CreatedBy, createdAt:r.CreatedAt });

export async function getGradingCriteria(params: Row) {
  for(const key of Object.keys(params))if(!['ojtSemesterId','page','limit'].includes(key))throw invalid(`Unknown query parameter: ${key}.`);
  const semesterId = params.ojtSemesterId === undefined ? null : positiveId(params.ojtSemesterId, 'ojtSemesterId');
  return academicTransaction(async c => {
    if (semesterId && !(await criteriaRepo.semesterExists(c, semesterId))) throw invalid('OJT semester not found.',404);
    const rows = await criteriaRepo.listTemplates(c, semesterId);
    const semesters = await criteriaRepo.listSemesters(c);
    const current = await criteriaRepo.currentSemesterId(c);
    return { items: rows.map(api), semesters, currentOjtSemesterId: current };
  });
}

export async function getEnterpriseGradingCriteria(params: Row, actor: { userId:number; roleCode:string }) {
  for(const key of Object.keys(params))if(key!=='assignmentId')throw invalid(`Unknown query parameter: ${key}.`);
  const assignmentId = positiveId(params.assignmentId, 'assignmentId');
  return academicTransaction(async c => {
    const assignment = await criteriaRepo.assignmentEnterprise(c, assignmentId);
    if (!assignment) throw invalid('Internship assignment not found.',404);
    await assertScope(c, actor, assignment.EnterpriseID);
    return assignmentGradingCriteria(c, assignmentId);
  });
}

export async function activeCriteria(c: PoolClient, semesterId: number) {
  const row = await criteriaRepo.selectedTemplate(c, semesterId);
  return row ? api(row) : { id:null, ojtSemesterId:semesterId, name:'Chưa có quy ước chấm điểm do Phòng Đào tạo ban hành', criteria:[] as Criterion[] };
}

// Cùng doanh nghiệp và đợt tiếp nhận dùng bộ của điểm gửi QHDN đầu tiên.
// Đợt chưa gửi điểm dùng bộ hiện hành; hồ sơ không qua đợt được nhóm theo kỳ OJT.
export async function assignmentGradingCriteria(c: PoolClient, assignmentId: number) {
  const row = await criteriaRepo.assignmentTemplate(c, assignmentId);
  return row ? api(row) : { id:null, name:'Chưa có quy ước chấm điểm do Phòng Đào tạo ban hành', criteria:[] as Criterion[] };
}

export async function saveGradingCriteria(body: unknown, actor: {userId:number;roleCode:string}) {
  if(!['ACADEMIC','ADMIN'].includes(actor.roleCode))throw invalid('Only Academic Affairs may manage grading criteria.',403,'FORBIDDEN');
  const b = inputObject(body,['name','criteria','reason']);
  const name = requiredText(b.name,'name',150), reason = requiredText(b.reason,'reason',2000), criteria = validateCriteria(b.criteria);
  return academicTransaction(async c => {
    await criteriaRepo.lockTemplateVersion(c);
    const latest=await criteriaRepo.latestTemplate(c);
    const version=(latest?.Version ?? 0)+1;
    const row=await criteriaRepo.createTemplate(c, version, name, criteria, actor.userId, reason);
    await criteriaRepo.auditTemplate(c, actor.userId, row.TemplateID, reason);
    return api(row);
  });
}
