import { academicPeriodStatusSql } from '../../academic/calendar/period-status';

export function enterpriseSemesterStatusSql(period: string, semester: string) {
  // Older OJT records may have no calendar link. Use their own dates in that case.
  return `CASE WHEN ${period}."AcademicPeriodID" IS NULL THEN (${academicPeriodStatusSql(semester)})
    ELSE (${academicPeriodStatusSql(period)}) END`;
}

export function activeRecruitmentWindowSql(semesterId: string) {
  return `EXISTS (SELECT 1 FROM "RecruitmentWindows" recruitment
    WHERE recruitment."OJTSemesterID"=${semesterId}
      AND recruitment."Status"='OPEN'
      AND recruitment."StartsAt"<=statement_timestamp()
      AND recruitment."EndsAt">statement_timestamp())`;
}

// The candidate round filter includes ongoing and historical rounds. An OPEN
// round whose deadline passed is historical too, even before a job closes it.
export function visibleEnterpriseRecruitmentRoundSql(round: string) {
  return `(${round}."Status"='CLOSED'
    OR (${round}."Status"='OPEN' AND ${round}."StartsAt"<=statement_timestamp()))`;
}

// Enterprise work can start when recruitment opens, before the OJT academic period starts.
export function enterpriseWorkPeriodStatusSql(period: string, semester: string) {
  const academicStatus = enterpriseSemesterStatusSql(period, semester);
  return `CASE WHEN (${academicStatus})='PLANNED' AND ${activeRecruitmentWindowSql(`${semester}."OJTSemesterID"`)}
    THEN 'ACTIVE' ELSE (${academicStatus}) END`;
}

export function visibleEnterpriseSemester(semesterId: string) {
  return `EXISTS (SELECT 1 FROM "OJTSemesters" term
    LEFT JOIN "AcademicPeriods" period ON period."AcademicPeriodID"=term."AcademicPeriodID"
    WHERE term."OJTSemesterID"=${semesterId}
      AND ((${enterpriseSemesterStatusSql('period','term')}) IN ('ACTIVE','CLOSED')
        OR ${activeRecruitmentWindowSql('term."OJTSemesterID"')}))`;
}
