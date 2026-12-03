import type { PoolClient } from 'pg';
import { inputError as academicError } from '../../../shared/errors';
import { dateInput,dateRange } from '../../../shared/validation/date';
import { inputObject,positiveId,requiredText } from '../../../shared/validation/primitives';
import { enrichListRows } from '../../list-context/list-context.repository';
import { audit } from '../../system/audit.repository';
import { academicTransaction } from '../academic-transaction.service';
import { syncStudentProgress,validateCalendar } from '../calendar/calendar-integrity.service';
import { ensureOjtSemesterForPeriod } from '../calendar/ojt-semester-link';
import { findRecord } from './academic-read.service';
import { asApi } from './academic.mapper';
import { cohortGroup,deleteCohortCurriculumPeriods,insertCohortCurriculumPeriod,lockedOjtSemester,lockedPlacement,lockedStudent,placementSummary,resources,saveResourceRow,setStudentProgram,trainingProgramExists,updateOjtSemester,upsertCohortGroup,upsertPlacement,type AcademicRecord,type Resource } from './academic.repository';
import { statusInput } from './academic.validation';

function parseResource(resource: Resource, input: unknown, old?: AcademicRecord): AcademicRecord {
  const keys = [...Object.keys(resources[resource].fields), ...(resource === 'cohorts' ? ['groups'] : resource === 'academic-periods' ? ['ojt'] : [])];
  const patch = inputObject(input, keys);
  const row = { ...old, ...patch };
  row.status = statusInput(row.status, resource === 'cohorts' ? 'ACTIVE' : 'PLANNED');
  const codeKey = Object.entries(resources[resource].fields).find(([,column]) => column === resources[resource].code)![0];
  row[codeKey] = requiredText(row[codeKey], codeKey, resource === 'academic-periods' ? 30 : 20).toUpperCase();
  if (resource !== 'academic-years') row.name = requiredText(row.name, 'name', 100);
  if (resource === 'cohorts') {
    if (typeof row.enrollmentYear !== 'number' || !Number.isInteger(row.enrollmentYear) || row.enrollmentYear < 1900 || row.enrollmentYear > 2200) throw academicError('enrollmentYear must be an integer between 1900 and 2200.');
    if (!old || patch.groups !== undefined) {
      if (!Array.isArray(patch.groups) || !patch.groups.length || patch.groups.length > 4 || (!old && patch.groups.length !== 4)) throw academicError('Create a cohort with all four groups A–D; PATCH may update 1–4 groups.');
      const seen = new Set<string>();
      row.groups = patch.groups.map(value => {
        const group = inputObject(value, ['groupCode','entryAcademicPeriodId','curriculumPeriods']);
        if (typeof group.groupCode !== 'string' || !['A','B','C','D'].includes(group.groupCode) || seen.has(group.groupCode)) throw academicError('Provide distinct groupCode values A, B, C or D.');
        seen.add(group.groupCode);
        let curriculumPeriods;
        if(group.curriculumPeriods!==undefined){
          if(!Array.isArray(group.curriculumPeriods)||group.curriculumPeriods.length!==10)throw academicError('Provide all curriculum stages 0–9.');
          const stages=new Set<number>(),periods=new Set<number>();
          curriculumPeriods=group.curriculumPeriods.map(value=>{
            const m=inputObject(value,['semester','academicPeriodId']);
            if(typeof m.semester!=='number'||!Number.isInteger(m.semester)||m.semester<0||m.semester>9||stages.has(m.semester))throw academicError('Curriculum stages must be distinct integers 0–9.');
            const academicPeriodId=positiveId(m.academicPeriodId,'academicPeriodId');
            if(periods.has(academicPeriodId))throw academicError('Each calendar period can map to only one curriculum stage in a group.');
            stages.add(m.semester);periods.add(academicPeriodId);return {semester:m.semester,academicPeriodId};
          });
          if(curriculumPeriods.find(m=>m.semester===0)?.academicPeriodId!==group.entryAcademicPeriodId)throw academicError('Stage 0 must match the group entry period.');
        }
        return {groupCode:group.groupCode,entryAcademicPeriodId:positiveId(group.entryAcademicPeriodId,'entryAcademicPeriodId'),curriculumPeriods};
      });
    }
    return row;
  }
  row.startDate = dateInput(row.startDate, 'startDate');
  row.endDate = dateInput(row.endDate, 'endDate');
  dateRange(row.startDate, row.endDate);
  if (resource !== 'academic-years') row.academicYearId = positiveId(row.academicYearId, 'academicYearId');
  if (resource === 'academic-periods') {
    if (!['SEMESTER','BLOCK3'].includes(row.kind)) throw academicError('kind must be SEMESTER or BLOCK3.');
    row.block10StartDate = row.block10StartDate ?? null;
    row.block10EndDate = row.block10EndDate ?? null;
    if (row.block10StartDate !== null || row.block10EndDate !== null) {
      if (row.kind !== 'SEMESTER') throw academicError('Block 10 phải thuộc học kỳ chính.');
      const start = dateInput(row.block10StartDate, 'block10StartDate');
      const end = dateInput(row.block10EndDate, 'block10EndDate');
      dateRange(start, end, 'Block 10');
      if (start < row.startDate || end > row.endDate) throw academicError('Block 10 phải nằm trong học kỳ tương ứng.');
    }
    row.parentPeriodId = row.parentPeriodId ?? null;
    if (row.kind === 'BLOCK3') row.parentPeriodId = positiveId(row.parentPeriodId, 'parentPeriodId');
    else if (row.parentPeriodId !== null) throw academicError('SEMESTER cannot have parentPeriodId. Set it to null when changing kind.');
  }
  delete row.ojt;
  if (resource === 'academic-periods' && patch.ojt !== undefined) {
    if (row.kind !== 'SEMESTER') throw academicError('Block 3 does not have a separate OJT record.');
    row.ojt = inputObject(patch.ojt, ['startDate','endDate','regStartDate','regEndDate','status']);
    if (!Object.keys(row.ojt).length) throw academicError('Provide at least one OJT field.');
  }
  return row;
}

export async function saveResource(resource: Resource, input: unknown, actorId: number, id?: number, existingClient?: PoolClient) {
  return academicTransaction(client => saveResourceWithClient(client, resource, input, actorId, id), existingClient);
}

// A year-calendar update shares one transaction and validates its final state once.
export async function finalizeCalendar(client: PoolClient) {
  await validateCalendar(client);
  await syncStudentProgress(client);
}

export async function saveResourceWithClient(client: PoolClient, resource: Resource, input: unknown, actorId: number, id?: number, validate = true) {
    const before = id === undefined ? undefined : await findRecord(client, resource, id);
    const row = parseResource(resource, input, before);
    const config = resources[resource];
    const saved = asApi(resource, await saveResourceRow(client,resource,row,id));
    if (resource === 'academic-periods' && saved.kind === 'SEMESTER') {
      saved.ojtSemesterId = await ensureOjtSemesterForPeriod(client, saved.id);
      if (row.ojt !== undefined || before?.ojt) {
        const ojt = row.ojt ?? {};
        const oldOjt = await lockedOjtSemester(client,saved.ojtSemesterId);
        const day = (value: any) => value instanceof Date ? `${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,'0')}-${String(value.getDate()).padStart(2,'0')}` : value;
        const start = dateInput(ojt.startDate ?? (before?.ojt?.startDate === before?.startDate ? row.startDate : before?.ojt?.startDate) ?? day(oldOjt.StartDate), 'ojt.startDate');
        const end = dateInput(ojt.endDate ?? (before?.ojt?.endDate === before?.endDate ? row.endDate : before?.ojt?.endDate) ?? day(oldOjt.EndDate), 'ojt.endDate');
        dateRange(start, end, 'OJT');
        if (start < row.startDate || end > row.endDate) throw academicError('OJT dates must be within the academic semester.');
        const regStart = 'regStartDate' in ojt ? ojt.regStartDate : day(oldOjt.RegStartDate);
        const regEnd = 'regEndDate' in ojt ? ojt.regEndDate : day(oldOjt.RegEndDate);
        if ((regStart == null) !== (regEnd == null)) throw academicError('Provide both OJT registration dates or clear both.');
        if (regStart != null) { dateRange(dateInput(regStart,'ojt.regStartDate'), dateInput(regEnd,'ojt.regEndDate')); if (regEnd > start) throw academicError('OJT registration must end on or before its start date.'); }
        await updateOjtSemester(client,saved.ojtSemesterId,start,end,regStart??null,regEnd??null,statusInput(ojt.status??oldOjt.Status));
      }
      Object.assign(saved, await findRecord(client, resource, saved.id));
    }
    if (resource === 'cohorts') {
      for (const group of row.groups) { await upsertCohortGroup(client,saved.id,group.groupCode,group.entryAcademicPeriodId);
        if(group.curriculumPeriods!==undefined){
          await deleteCohortCurriculumPeriods(client,saved.id,group.groupCode);
          for(const m of group.curriculumPeriods)await insertCohortCurriculumPeriod(client,saved.id,group.groupCode,m.semester,m.academicPeriodId);
        }
      }
      saved.groups = (await findRecord(client, resource, saved.id)).groups;
    }
    if (validate) await finalizeCalendar(client);
    if (resource === 'academic-years') Object.assign(saved, await findRecord(client, resource, saved.id));
    await audit(client, actorId, config.table, saved.id, id === undefined ? 'CREATE' : 'UPDATE', before ?? null, saved);
    return (await enrichListRows(client, [saved]))[0];
}

export async function assignPlacementWithClient(client:PoolClient,studentId:number,input:unknown,actorId:number) {
  const patch = inputObject(input, ['cohortId','groupCode','entryAcademicPeriodId','currentAcademicPeriodId','programId','reason']);
  const reason = requiredText(patch.reason, 'reason', 1000);

    const student = await lockedStudent(client,studentId);
    if (!student) throw academicError('Student not found.', 404, 'STUDENT_NOT_FOUND');
    const previous = await lockedPlacement(client,studentId);
    const cohortId = positiveId(patch.cohortId ?? previous?.CohortID, 'cohortId');
    const groupCode = patch.groupCode ?? previous?.GroupCode;
    if (typeof groupCode !== 'string' || !['A','B','C','D'].includes(groupCode)) throw academicError('groupCode must be A, B, C or D.');
    const group = await cohortGroup(client,cohortId,groupCode);
    if (!group) throw academicError('Cohort/group is not configured.', 404, 'COHORT_GROUP_NOT_FOUND');
    if (group.Status === 'ARCHIVED') throw academicError('Cannot assign an archived cohort.', 409, 'COHORT_ARCHIVED');
    const changedGroup = !previous || previous.CohortID !== cohortId || previous.GroupCode !== groupCode;
    const entryId = positiveId(patch.entryAcademicPeriodId ?? (changedGroup ? group.EntryAcademicPeriodID : previous.EntryAcademicPeriodID), 'entryAcademicPeriodId');
    const currentId = positiveId(patch.currentAcademicPeriodId ?? previous?.CurrentAcademicPeriodID, 'currentAcademicPeriodId');
    if (patch.programId !== undefined) {
      const programId = positiveId(patch.programId, 'programId');
      if (!await trainingProgramExists(client,programId)) throw academicError('Training program not found.', 404, 'PROGRAM_NOT_FOUND');
      await setStudentProgram(client,studentId,programId);
    }
    await upsertPlacement(client,studentId,cohortId,groupCode,entryId,currentId,actorId);
    await validateCalendar(client);
    await syncStudentProgress(client);
    const result = await placementSummary(client,studentId);
    await audit(client, actorId, 'StudentAcademicPlacements', studentId, 'UPDATE_ACADEMIC_PLACEMENT', { placement: previous ?? null, programId: student.ProgramID, currentSemester: student.CurrentSemester }, result, reason);
    return result;

}
