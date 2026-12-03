import type { PoolClient } from 'pg';

export const hasPublishedEvaluationResult = (c:PoolClient, params:any[]) => c.query('SELECT 1 FROM "OJTResults" WHERE "AssignmentID"=$1', params);

export const lockExistingEvaluation = (c:PoolClient, params:any[]) => c.query('SELECT * FROM "InternshipEvaluations" WHERE "AssignmentID"=$1 FOR UPDATE', params);
