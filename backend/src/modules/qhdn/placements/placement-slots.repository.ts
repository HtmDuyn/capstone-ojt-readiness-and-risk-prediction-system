export const coordinationSlotsSql = `GREATEST(0,COALESCE(p."Capacity",0)-public."RecruitmentOccupiedSlots"(p."PositionID")-
 (SELECT count(*)::int FROM "StudentEnterpriseCoordination" pending WHERE pending."PositionID"=p."PositionID"
  AND pending."Decision"='PENDING' AND pending."Source" IN ('QHDN_COORDINATION','QHDN_APPLICATION')))`;
