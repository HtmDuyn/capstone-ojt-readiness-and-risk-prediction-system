import type { PoolClient } from 'pg';

// Accepted decisions and active assignments share one position's capacity.
export const reservedSeats = (alias: string) => `((SELECT count(*)::int FROM "InternshipAssignments" a
  WHERE a."PositionID"=${alias}."PositionID" AND COALESCE(UPPER(a."Status"),'') NOT IN ('CANCELLED','CANCELED'))
  + (SELECT count(*)::int FROM "StudentEnterpriseCoordination" co
  WHERE co."PositionID"=${alias}."PositionID" AND UPPER(co."Decision") IN ('ACCEPTED','ACCEPT','APPROVED')
  AND NOT EXISTS (SELECT 1 FROM "StudentEnterpriseCoordination" newer WHERE newer."PreviousCoordinationID"=co."CoordinationID")
  AND NOT EXISTS (SELECT 1 FROM "InternshipAssignments" assigned WHERE assigned."CoordinationID"=co."CoordinationID")))`;

export const countOccupiedSlots = (client: PoolClient, positionId: number) =>
  client.query<{ n: number }>('SELECT public."RecruitmentOccupiedSlots"($1) AS n', [positionId]);

export const refreshPositionSlots = (client: PoolClient, positionId: number) =>
  client.query('UPDATE "InternshipPositions" SET "RemainingSlots"=GREATEST(0,"Capacity"-public."RecruitmentOccupiedSlots"($1)) WHERE "PositionID"=$1', [positionId]);
