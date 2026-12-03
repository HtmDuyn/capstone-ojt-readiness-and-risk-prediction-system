import { readTransaction } from '../../../database/read-transaction';
import type { Actor } from "../../../shared/actor.types";
import { pagination } from '../../../shared/validation/pagination';
import { positiveId } from '../../../shared/validation/primitives';
import { staff } from '../../ojt-catalog/staff.policy';
import type { Row } from "../../ojt-registration/windows/window.types";
import { bulkCoordinationBlockedReason,coordinationAvailability } from '../placements/placement.policy';
import { placementBoard } from '../placements/placement.service';
import { findCoordinationStudents } from './coordination-students.repository';

// Coordination follows student/semester records, including historical outcomes.
// Current eligibility is required for new actions, not for reading past records.
export async function coordinationStudents(params: Row, actor: Actor) {
  staff(actor);
  const page = pagination(params, ['ojtSemesterId']);
  const semesterId = params.ojtSemesterId === undefined ? null : positiveId(params.ojtSemesterId, 'ojtSemesterId');
  const roster = await readTransaction(client => findCoordinationStudents(client, semesterId, page));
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
