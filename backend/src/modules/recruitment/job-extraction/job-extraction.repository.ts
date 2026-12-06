import { query } from '../../../config/database';
export const jobSourceCte = `WITH sources AS (
  SELECT p."PostID",jsonb_build_object('title',p."Title",'content',p."Content",'benefits',p."Benefits",
    'positions',positions.items) AS source
  FROM "RecruitmentPosts" p JOIN "Enterprises" e ON e."EnterpriseID"=p."EnterpriseID"
  CROSS JOIN LATERAL (SELECT jsonb_agg(jsonb_build_object('id',pos."PositionID",'title',pos."Title",
    'description',pos."Description",'requiredSkills',pos."RequiredSkills",'preferredSkills',pos."PreferredSkills",'suitableMajors',pos."SuitableMajors",'otherRequirements',pos."OtherRequirements",'location',pos."Location",'workMode',pos."WorkMode")
    ORDER BY pos."PositionID") AS items FROM "RecruitmentPostPositions" pp
    JOIN "InternshipPositions" pos ON pos."PositionID"=pp."PositionID"
    WHERE pp."PostID"=p."PostID" AND pos."Status"='OPEN' AND pos."Capacity">0
    AND pos."DeletedAt" IS NULL AND pos."ArchivedAt" IS NULL) positions
  WHERE p."EnterpriseManaged" AND p."Status"='PUBLISHED' AND p."ArchivedAt" IS NULL
    AND (p."DeadlineAt" IS NULL OR p."DeadlineAt">clock_timestamp())
    AND e."Status"='ACTIVE' AND e."DeletedAt" IS NULL AND positions.items IS NOT NULL
), current_sources AS (SELECT *,md5(source::text) AS hash FROM sources)`;

export async function expireJobExtractionLeases() {
  await query(`UPDATE "RecruitmentPostExtractions" SET "Status"='FAILED',"LeaseUntil"=NULL,
    "LastError"='JOB_LEASE_EXPIRED',"UpdatedAt"=now() WHERE "Status"='PROCESSING' AND "Attempts">=5 AND "LeaseUntil"<now()`);
}

export async function nextJobExtractionCandidate(schemaVersion: string, model: string) {
  return (await query(`${jobSourceCte} SELECT s.* FROM current_sources s
    LEFT JOIN "RecruitmentPostExtractions" x ON x."PostID"=s."PostID" AND x."SourceHash"=s.hash
      AND x."SchemaVersion"=$1 AND x."Model"=$2
    WHERE x."ExtractionID" IS NULL OR (x."Attempts"<5 AND (
      (x."Status" IN ('PENDING','FAILED','STALE') AND x."NextAttemptAt"<=now())
      OR (x."Status"='PROCESSING' AND x."LeaseUntil"<now())))
    ORDER BY x."NextAttemptAt" NULLS FIRST,s."PostID" LIMIT 1`, [schemaVersion, model])).rows[0];
}

export async function claimJobExtraction(postId: number, hash: string, schemaVersion: string, model: string, token: string) {
  return (await query(`INSERT INTO "RecruitmentPostExtractions"
    ("PostID","SourceHash","SchemaVersion","Model","Status","Attempts","RequestToken","LeaseUntil")
    VALUES ($1,$2,$3,$4,'PROCESSING',1,$5,now()+interval '3 minutes')
    ON CONFLICT ("PostID","SourceHash","SchemaVersion","Model") DO UPDATE SET "Status"='PROCESSING',"Profile"=NULL,
      "Attempts"="RecruitmentPostExtractions"."Attempts"+1,"RequestToken"=$5,"LeaseUntil"=now()+interval '3 minutes',"UpdatedAt"=now()
    WHERE "RecruitmentPostExtractions"."Attempts"<5 AND (
      ("RecruitmentPostExtractions"."Status" IN ('PENDING','FAILED','STALE') AND "RecruitmentPostExtractions"."NextAttemptAt"<=now())
      OR ("RecruitmentPostExtractions"."Status"='PROCESSING' AND "RecruitmentPostExtractions"."LeaseUntil"<now()))
    RETURNING "ExtractionID"`, [postId, hash, schemaVersion, model, token])).rows[0];
}

export async function finishJobExtraction(extractionId: number, postId: number, hash: string, profile: unknown, failure: string | null, token: string) {
  return (await query(`${jobSourceCte}, outcome AS (
    SELECT EXISTS(SELECT 1 FROM current_sources WHERE "PostID"=$2 AND hash=$3) AS current
  ) UPDATE "RecruitmentPostExtractions" x SET
    "Status"=CASE WHEN NOT o.current THEN 'STALE' WHEN $5::text IS NOT NULL THEN 'FAILED' ELSE 'READY' END,
    "Profile"=CASE WHEN o.current AND $5::text IS NULL THEN $4::jsonb ELSE NULL END,
    "LastError"=CASE WHEN o.current THEN $5::text ELSE 'JOB_SOURCE_CHANGED' END,
    "LeaseUntil"=NULL,"NextAttemptAt"=now()+interval '5 minutes',"UpdatedAt"=now()
    FROM outcome o WHERE x."ExtractionID"=$1 AND x."RequestToken"=$6 AND x."Status"='PROCESSING'
    RETURNING x."Status"`, [extractionId, postId, hash, profile ? JSON.stringify(profile) : null, failure, token])).rows[0];
}
