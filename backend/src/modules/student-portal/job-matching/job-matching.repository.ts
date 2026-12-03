import type { PoolClient } from 'pg';
import { jobSourceCte } from '../../recruitment/job-extraction/job-extraction.repository';

export const findConfirmedStudentCvExtraction = (c:PoolClient, params:any[]) => c.query(`SELECT * FROM "StudentCVExtractions" WHERE "StudentID"=$1 AND "CVFileID"=$2
      AND "SchemaVersion"=$3 AND ($4::text IS NULL OR "Model"=$4) ORDER BY "AnalysisID" DESC LIMIT 1`, params);

export const findPostExtractionsForMatches = (c:PoolClient, params:any[]) => c.query(`${jobSourceCte}
      SELECT s."PostID" AS "postId",s.hash,x."ExtractionID"::text AS "extractionId",x."Profile" AS profile
      FROM current_sources s JOIN "RecruitmentPostExtractions" x ON x."PostID"=s."PostID" AND x."SourceHash"=s.hash
      WHERE s."PostID"=ANY($1::int[]) AND x."Status"='READY' AND x."SchemaVersion"=$2 AND x."Model"=$3`, params);

export const findPostExtractionError = (c:PoolClient, params:any[]) => c.query(`SELECT "LastError" FROM "RecruitmentPostExtractions"
        WHERE "Model"=$1 AND "SchemaVersion"=$2 AND "Status" IN ('READY','FAILED')
        ORDER BY "UpdatedAt" DESC,"ExtractionID" DESC LIMIT 1`, params);
