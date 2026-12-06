import type { PoolClient } from 'pg';
import { preloadedReads } from '../../../database/preloaded-reads';
import * as admission from '../../student-portal/admission.repository';
import * as pathway from '../../academic/calendar/pathway.repository';
import * as application from './ojt-application.repository';
import * as opportunities from './job-application.repository';

export function matchingOpportunityReads(client: PoolClient, studentId: number, window: Record<string, any>) {
  const semesterId = window.OJTSemesterID;
  const reads = [
    (c: PoolClient) => application.ojtPassed(c, studentId),
    (c: PoolClient) => admission.studentPassedOjt202(c, [studentId]),
    (c: PoolClient) => admission.findDirectEligibility(c, [studentId, semesterId]),
    (c: PoolClient) => admission.findCalculatedEligibility(c, [studentId]),
    (c: PoolClient) => admission.findOpenRecruitmentRound(c, [semesterId]),
    (c: PoolClient) => pathway.ojtSemesterPeriod(c, semesterId),
    (c: PoolClient) => opportunities.studentRegistration(c, studentId, semesterId),
    (c: PoolClient) => opportunities.opportunityStudentScope(c, studentId),
    (c: PoolClient) => application.applicationProgress(c, studentId, semesterId),
  ];
  if (window.AcademicPeriodID) reads.push(
    c => pathway.actualPeriod(c, window.AcademicPeriodID),
    c => pathway.relativeSemester(c, studentId, window.AcademicPeriodID),
  );
  if (window.RecruitmentRoundID) reads.push(c => application.applicationRound(c, window.RecruitmentRoundID));
  return preloadedReads(client, reads);
}
