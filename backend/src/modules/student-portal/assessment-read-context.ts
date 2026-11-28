import type { AcademicProgressData } from '../students/academic-progress';
import type { RiskContext } from './ojt-risk-context';
import type { OjtHorizon } from './ojt-horizon';

// Created inside one authorized, read-only assessment transaction. Never kept
// between requests: grade/curriculum changes must affect the very next read.
export interface AssessmentReadContext {
  source?: AcademicProgressData;
  prerequisiteGroups?: Record<string, any>[];
  riskContext?: RiskContext;
  horizon?: OjtHorizon;
  historical?: boolean;
  studyPeriod?: { curriculumSemester: number | null; referenceDate: Date };
}
