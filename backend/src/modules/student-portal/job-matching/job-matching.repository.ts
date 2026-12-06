import type { PoolClient } from 'pg';
import { jobSourceCte } from '../../recruitment/job-extraction/job-extraction.repository';

// One round trip for the latest CV, its current analysis and official major.
// The authenticated active student is checked by the caller first.
export const matchingCvContext = async (c:PoolClient, studentId:number, programId:number, schema:string, model:string|null) =>
  (await c.query(`SELECT cv."CVFileID" AS "cvFileId",analysis."AnalysisID",analysis."Status",analysis."Revision",analysis."Profile",specialization."SpecializationName"
    FROM (SELECT $1::int AS "StudentID") context
    LEFT JOIN LATERAL (SELECT "CVFileID" FROM "StudentCVFiles" WHERE "StudentID"=context."StudentID" ORDER BY "CVFileID" DESC LIMIT 1) cv ON true
    LEFT JOIN LATERAL (SELECT "AnalysisID","Status","Revision","Profile" FROM "StudentCVExtractions"
      WHERE "StudentID"=context."StudentID" AND "CVFileID"=cv."CVFileID" AND "SchemaVersion"=$3 AND ($4::text IS NULL OR "Model"=$4)
      ORDER BY "AnalysisID" DESC LIMIT 1) analysis ON true
    LEFT JOIN "TrainingPrograms" program ON program."ProgramID"=$2
    LEFT JOIN "Specializations" specialization ON specialization."SpecializationID"=program."SpecializationID"`,
  [studentId,programId,schema,model])).rows[0];

export const findConfirmedStudentCvExtraction = (c:PoolClient, params:any[]) => c.query(`SELECT * FROM "StudentCVExtractions" WHERE "StudentID"=$1 AND "CVFileID"=$2
      AND "SchemaVersion"=$3 AND ($4::text IS NULL OR "Model"=$4) ORDER BY "AnalysisID" DESC LIMIT 1`, params);

export const findPostExtractionsForMatches = (c:PoolClient, params:any[]) => c.query(`${jobSourceCte}
      SELECT s."PostID" AS "postId",s.hash,x."ExtractionID"::text AS "extractionId",x."Profile" AS profile
      FROM current_sources s JOIN "RecruitmentPostExtractions" x ON x."PostID"=s."PostID" AND x."SourceHash"=s.hash
      WHERE s."PostID"=ANY($1::int[]) AND x."Status"='READY' AND x."SchemaVersion"=$2 AND x."Model"=$3`, params);

export const findPostExtractionError = (c:PoolClient, params:any[]) => c.query(`SELECT "LastError" FROM "RecruitmentPostExtractions"
        WHERE "Model"=$1 AND "SchemaVersion"=$2 AND "Status" IN ('READY','FAILED')
        ORDER BY "UpdatedAt" DESC,"ExtractionID" DESC LIMIT 1`, params);
