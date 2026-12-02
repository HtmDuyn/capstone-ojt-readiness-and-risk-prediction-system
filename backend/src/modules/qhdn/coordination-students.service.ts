import { calculatedEligibilitySql, latestOjt202PassedSql } from '../eligibility/frontend-results.service';
import { pagination, positiveId } from '../students/student.validation';
import type { Actor, Row } from '../ojt-registration/window.service';
import { staff } from './catalog.service';
import { readTransaction } from './read.repository';
import { placementBoard } from './placement.service';
import { bulkCoordinationBlockedReason, coordinationAvailability } from './placement.policy';

// Coordination follows student/semester records, including historical outcomes.
// Current eligibility is required for new actions, not for reading past records.
export async function coordinationStudents(params: Row, actor: Actor) {
  staff(actor);
  const page = pagination(params, ['ojtSemesterId']);
  const semesterId = params.ojtSemesterId === undefined ? null : positiveId(params.ojtSemesterId, 'ojtSemesterId');
  const roster = await readTransaction(async client => {
    const semesters = (await client.query(`SELECT "OJTSemesterID" AS id,"Name" AS name,
      CASE WHEN "Status"='OPEN' THEN 'ACTIVE' ELSE "Status" END AS status
      FROM "OJTSemesters" WHERE "Status" IN ('ACTIVE','OPEN','CLOSED')
      ORDER BY "StartDate" DESC NULLS LAST,"OJTSemesterID" DESC`)).rows;
    const from = `FROM "Students" s JOIN "Users" u USING ("UserID")
      LEFT JOIN "TrainingPrograms" program ON program."ProgramID"=s."ProgramID"
      LEFT JOIN "Specializations" major ON major."SpecializationID"=program."SpecializationID"
      LEFT JOIN LATERAL (SELECT ${calculatedEligibilitySql('s')} AS result) eligibility ON true
      JOIN LATERAL (
        SELECT r."OJTSemesterID" FROM "OJTRegistrations" r WHERE r."StudentID"=s."StudentID"
        UNION
        SELECT h."OJTSemesterID" FROM ojt_history."StudentEligibilityItems" h WHERE h."StudentID"=s."StudentID"
        UNION
        SELECT t."OJTSemesterID" FROM "OJTSemesters" t
        WHERE t."Status" IN ('ACTIVE','OPEN') AND eligibility.result->>'status'='ELIGIBLE'
          AND eligibility.result->>'isStale'='false'
          AND NOT ${latestOjt202PassedSql('s')}
          AND s."Status"='ACTIVE' AND u."Status"='ACTIVE'
      ) target_id ON true
      JOIN "OJTSemesters" target ON target."OJTSemesterID"=target_id."OJTSemesterID"
      WHERE s."DeletedAt" IS NULL AND target."Status" IN ('ACTIVE','OPEN','CLOSED')
        AND ($1::int IS NULL OR target."OJTSemesterID"=$1)`;
    const total = (await client.query(`SELECT count(*)::int AS total ${from}`, [semesterId])).rows[0].total;
    const items = (await client.query(`SELECT s."StudentID" AS id,s."StudentCode" AS "studentCode",u."FullName" AS "fullName",
      major."SpecializationName" AS "majorName",
      target."OJTSemesterID" AS "ojtSemesterId",target."Name" AS "semesterName",
      CASE WHEN target."Status"='OPEN' THEN 'ACTIVE' ELSE target."Status" END AS "semesterStatus",
      (s."Status"='ACTIVE' AND u."Status"='ACTIVE') AS "isActive",
      COALESCE(eligibility.result->>'status'='ELIGIBLE' AND eligibility.result->>'isStale'='false'
        AND NOT ${latestOjt202PassedSql('s')},false) AS "isFreshEligible"
      ${from} ORDER BY s."StudentCode",s."StudentID",target."OJTSemesterID"
      LIMIT $2 OFFSET $3`, [semesterId, page.limit, page.offset])).rows;
    return { items, semesters, total, page: page.page, limit: page.limit };
  });
  const semesterIds = [...new Set(roster.items.map(student => student.ojtSemesterId as number))];
  const semesterBoards = [];
  for (const id of semesterIds) semesterBoards.push({ ...await placementBoard({ ojtSemesterId: id }, actor), ojtSemesterId: id });
  const boards = new Map(semesterBoards.map(board => [board.ojtSemesterId, board]));
  const items = roster.items.map(student => {
    const board = boards.get(student.ojtSemesterId)!;
    const placement = board.items.find(item => item.id === student.id);
    const state = { ...placement, isActive: student.isActive, isFreshEligible: student.isFreshEligible, semesterStatus: student.semesterStatus };
    const availability = coordinationAvailability(state, board.context);
    const blockedReason = student.semesterStatus === 'CLOSED' ? 'Kỳ OJT đã đóng; chỉ có thể xem hồ sơ.'
      : !student.isFreshEligible ? 'Cần kết quả đủ điều kiện OJT còn hiệu lực để điều phối.'
      : availability.coordinationBlockedReason;
    return { ...placement, ...student, hasAssignment: placement?.hasAssignment ?? false,
      needsFollowUp: placement?.needsFollowUp ?? false,
      canCoordinate: blockedReason === null, coordinationBlockedReason: blockedReason,
      bulkCoordinationBlockedReason: bulkCoordinationBlockedReason(state, board.context) };
  });
  return { ...roster, items, semesterBoards };
}
