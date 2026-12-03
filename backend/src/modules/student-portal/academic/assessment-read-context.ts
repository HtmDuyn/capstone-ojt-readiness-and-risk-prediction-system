import type { AcademicProgressData } from '../../students/progress/academic-progress';
import type { OjtHorizon } from '../risk/ojt-horizon.policy';
import type { RiskContext } from '../risk/ojt-risk-context.service';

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
