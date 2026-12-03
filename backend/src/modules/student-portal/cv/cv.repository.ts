import type { PoolClient } from 'pg';
import { publicPositionSelect } from '../../recruitment/recruitment.repository';

export const findCompletedCvAnalysis = (c:PoolClient, params:any[]) => c.query('SELECT j."Result" FROM "CVAnalysisJobs" j JOIN "StudentCVVersions" v ON v."CVID"=j."CVID" WHERE j."StudentID"=$1 AND v."RetiredAt" IS NULL AND j."Status"=\'COMPLETED\' ORDER BY j."AnalysisID" DESC LIMIT 1', params);

export const findMatchablePositions = (c:PoolClient, params:any[]) => c.query(publicPositionSelect+' AND p."OJTSemesterID"=$1 ORDER BY p."PositionID" LIMIT 500', params);
