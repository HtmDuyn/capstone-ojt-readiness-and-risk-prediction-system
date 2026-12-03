import type { PoolClient } from 'pg';
import { readTransaction } from '../../database/read-transaction';
import type { Actor } from "../../shared/actor.types";
import { inputError as invalid } from '../../shared/errors';
import { dateInput } from '../../shared/validation/date';
import { pagination } from '../../shared/validation/pagination';
import { inputObject,optionalText,positiveId,requiredText } from '../../shared/validation/primitives';
import { academicTransaction } from '../academic/academic-transaction.service';
import { fingerprint } from '../eligibility/checks/eligibility.service';
import { assertScope,enterpriseScope } from '../enterprise-access/enterprise-access.service';
import { enrichListRows } from '../list-context/list-context.repository';
import { audit } from '../system/audit.repository';
import { createInternshipTasks,deleteInternshipTask,findEnterpriseTaskDashboard,findInternshipTasks,findInvalidTaskDeadline,findTaskBatchReplay,hasTaskActivity,lockTaskAssignments,lockUnusedTask,notifyAssignedTasks,studentOwnsTask,taskAssignedAt,taskTimeSchemaReady } from './task.repository';

export async function assignTasks(body: unknown, actor: Actor) {
  if (actor.roleCode !== 'ENTERPRISE') throw invalid('Enterprise role required.',403);
  const b = inputObject(body,['assignmentIds','tasks','idempotencyKey']);
  const key = requiredText(b.idempotencyKey,'idempotencyKey',100);
  if (!Array.isArray(b.assignmentIds) || !b.assignmentIds.length || b.assignmentIds.length > 500) throw invalid('Select 1–500 assignments.');
  const ids = b.assignmentIds.map((id:unknown)=>positiveId(id,'assignmentId'));
  if (new Set(ids).size!==ids.length) throw invalid('Duplicate assignment IDs.');
  if (!Array.isArray(b.tasks) || !b.tasks.length || b.tasks.length>50 || b.tasks.length*ids.length>5000) throw invalid('Provide 1–50 tasks, at most 5000 assignments of tasks.');
  const tasks = b.tasks.map((raw:unknown)=>{
    const t=inputObject(raw,['name','description','dueDate','assignedByName']);
    const dueDate = requiredText(t.dueDate,'dueDate',16);
    dateInput(dueDate.slice(0,10),'dueDate');
    if (dueDate.length !== 10 && !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(dueDate))
      throw invalid('Hạn nộp phải có ngày và giờ hợp lệ theo giờ Việt Nam.');
    const assignedByName=typeof t.assignedByName==='string'&&!t.assignedByName.trim()?null:optionalText(t.assignedByName,'assignedByName',150);
    return {name:requiredText(t.name,'name',200),description:optionalText(t.description,'description',10000),dueDate,assignedByName};
  });
  // Giữ hash cũ cho request chưa có tên mentor; đổi tên người giao phải tạo nội dung idempotency khác.
  const hash=fingerprint({ids,tasks:tasks.map(({assignedByName,...task})=>assignedByName===null?task:{...task,assignedByName})});
  return academicTransaction(async c=>{
    const old=(await findTaskBatchReplay(c, [key])).rows[0];
    if(old){if(old.UserID!==actor.userId||old.data.hash!==hash)throw invalid('Idempotency key conflict.',409);return {...old.data.result,replayed:true};}
    const companyId=await enterpriseScope(c,actor);
    if(companyId===null)throw invalid('Enterprise role required.',403);
    const assignments=await lockTaskAssignments(c, [ids]);
    if(assignments.rows.length!==ids.length)throw invalid('Internship assignment not found.',404,'QHDN_RECORD_NOT_FOUND');
    for(const assignment of assignments.rows){
      if(assignment.EnterpriseID!==companyId)throw invalid('This internship belongs to another enterprise.',403,'FORBIDDEN');
      if(assignment.EvaluationFinalized)throw invalid('Sinh viên đã chốt điểm, không thể giao thêm nhiệm vụ.',409,'OJT_SCORE_FINALIZED');
      if(!['ASSIGNED','ACTIVE','IN_PROGRESS'].includes(String(assignment.Status).toUpperCase()))throw invalid('Tasks require an accepted, ongoing internship.',409);
    }
    const deadlines=tasks.map(task=>task.dueDate.length===10 ? task.dueDate+'T23:59:59.999999' : task.dueDate);
    const assignedAt=(await taskAssignedAt(c)).rows[0].instant;
    const invalidDeadline=await findInvalidTaskDeadline(c, [ids,deadlines,assignedAt]);
    if(invalidDeadline.rowCount)throw invalid('Hạn nộp phải sau thời điểm giao và không vượt ngày kết thúc thực tập của các sinh viên đã chọn.');
    const {rows:[schema]}=await taskTimeSchemaReady(c);
    if(!schema.ready)throw invalid('Hệ thống chưa sẵn sàng lưu thông tin người giao nhiệm vụ. Vui lòng liên hệ quản trị viên.',503,'TASK_TIME_MIGRATION_REQUIRED');
    const created=(await createInternshipTasks(c, [ids,tasks.map(task=>task.name),tasks.map(task=>task.description),deadlines,assignedAt,tasks.map(task=>task.assignedByName)])).rows;
    const result={created:created.length,tasks:created};
    await notifyAssignedTasks(c, [created.map(task=>task.id)]);
    await audit(c,actor.userId,'InternshipTaskBatch',created[0].id,'ASSIGN_TASKS',null,{key,hash,result});
    return {...result,replayed:false};
  });
}

export async function deleteUnusedTask(taskId:number, actor:Actor) {
  if(actor.roleCode!=='ENTERPRISE') throw invalid('Enterprise role required.',403);
  return academicTransaction(async c=>{
    const company=await enterpriseScope(c,actor);
    // Student submissions lock this same task before adding an update.
    const row=(await lockUnusedTask(c, [taskId,company])).rows[0];
    if(!row) throw invalid('Không tìm thấy nhiệm vụ.',404);
    const activity=await hasTaskActivity(c, [taskId]);
    if(activity.rowCount) throw invalid('Nhiệm vụ đã có hoạt động, không thể xóa.',409);
    await deleteInternshipTask(c, [taskId]);
    await audit(c,actor.userId,'InternshipTasks',taskId,'DELETE_UNUSED_TASK',row,null);
    return {id:taskId};
  });
}

export async function dashboardTasks(actor: Actor) {
  return readTransaction(async c => {
    const companyId = await enterpriseScope(c, actor);
    const {rows: [summary]} = await findEnterpriseTaskDashboard(c, [companyId]);
    return summary;
  });
}

export async function listTasks(params:Record<string,unknown>, actor:Actor,existingClient?:PoolClient){
  const p=pagination(params,['assignmentId','companyId','studentId','positionId','ojtSemesterId']);
  if(p.offset>2147483647)throw invalid('Pagination exceeds allowed range.');
  const id=params.assignmentId===undefined?null:positiveId(params.assignmentId,'assignmentId');
  return readTransaction(async c=>{
    const company=params.companyId===undefined?null:positiveId(params.companyId,'companyId');
    const studentId=params.studentId===undefined?null:positiveId(params.studentId,'studentId');
    if(actor.roleCode==='ENTERPRISE'){positiveId(params.companyId,'companyId');await assertScope(c,actor,company!);}
    else if(actor.roleCode==='STUDENT'){
      positiveId(params.studentId,'studentId');
      if(!(await studentOwnsTask(c, [studentId,actor.userId])).rows.length)throw invalid('Student scope denied.',403,'FORBIDDEN');
    }else await enterpriseScope(c,actor);
    const positionId=params.positionId===undefined?null:positiveId(params.positionId,'positionId');
    const semesterId=params.ojtSemesterId===undefined?null:positiveId(params.ojtSemesterId,'ojtSemesterId');
    const rows=await findInternshipTasks(c, actor.roleCode, id, [id,company,studentId,positionId,p.limit,p.offset,semesterId]);
    return {...rows.rows[0],items:await enrichListRows(c,rows.rows[0].items),page:p.page,limit:p.limit};
  },existingClient);
}
