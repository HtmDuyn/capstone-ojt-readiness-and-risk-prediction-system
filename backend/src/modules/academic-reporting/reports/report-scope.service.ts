import type { PoolClient } from 'pg';
import { inputError as invalid } from '../../../shared/errors';
import { enrichListRows } from '../../list-context/list-context.repository';
import * as reportRepo from './report-read.repository';
import { filters,readScopeReports,report,type Row } from './report.service';

// Reads may span every OJT semester. Notification writes still require an explicit scope.
export async function readReports(client:PoolClient, params:Row, extra:string[] = [],lockSource=true) {
  const requested = filters(params, extra, false);
  const semesters = await reportRepo.reportSemesters(client,requested.ojtSemesterId??null);
  if (requested.ojtSemesterId && !semesters.length) throw invalid('OJT semester not found.',404,'OJT_SEMESTER_NOT_FOUND');
  const scopes = semesters.map(row => ({...requested,ojtSemesterId:row.ojtSemesterId,
    academicPeriodId:requested.academicPeriodId ?? row.academicPeriodId ?? null,
    assessmentDeadline:requested.assessmentDeadline ?? row.assessmentDeadline ?? null}));
  const data:Row[] = lockSource ? [] : await readScopeReports(client, scopes);
  if (lockSource) for (const scope of scopes) data.push(await report(client,scope,undefined,true));
  return { requested, scopes:await enrichListRows(client,scopes), data };
}
