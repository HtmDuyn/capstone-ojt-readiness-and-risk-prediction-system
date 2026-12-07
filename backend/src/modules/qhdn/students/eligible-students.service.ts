import { readTransaction } from '../../../database/read-transaction';
import type { Actor } from "../../../shared/actor.types";
import { inputError as invalid } from '../../../shared/errors';
import { pagination } from '../../../shared/validation/pagination';
import { enumValue,positiveId,requiredText } from '../../../shared/validation/primitives';
import type { Row } from "../../ojt-registration/windows/window.types";
import { coordinationAvailability } from '../placements/placement.policy';
import { placementBoard } from '../placements/placement.service';
import { findEligibleStudents } from './eligible-students.repository';

export async function eligibleStudents(params: Row, actor: Actor) {
  if (!['ADMIN', 'OJT_COORD'].includes(actor.roleCode))
    throw invalid('Only QHDN staff can view the eligible roster.', 403, 'FORBIDDEN');
  const page = pagination(params, [
    'ojtSemesterId', 'studentId', 'handoffId', 'programId', 'cohortId',
    'groupCode', 'search', 'registrationStatus',
  ]);
  const validated: Row = {};
  for (const key of ['ojtSemesterId','studentId','programId','cohortId','handoffId']) if (params[key] !== undefined) validated[key] = positiveId(params[key], key);
  if (params.groupCode !== undefined) validated.groupCode = enumValue(params.groupCode, ['A','B','C','D'], 'groupCode');
  if (params.registrationStatus !== undefined) validated.registrationStatus = enumValue(params.registrationStatus, ['NOT_REGISTERED','SUBMITTED','APPROVED','REJECTED','LEGACY_REVIEW_REQUIRED'], 'registrationStatus');
  if (params.search !== undefined) validated.search = requiredText(params.search, 'search', 100);
  const roster = await readTransaction(client => findEligibleStudents(client, validated, page));
  // Attach placement context per student OJT semester. The coordination screen
  // displays the full eligible roster, which can span more than one semester.
  const semesterIds = params.ojtSemesterId === undefined
    ? [...new Set(roster.items.map(student => student.ojtSemesterId).filter((id): id is number => id !== null))]
    : [positiveId(params.ojtSemesterId, 'ojtSemesterId')];
  const boards: (Awaited<ReturnType<typeof placementBoard>> & { ojtSemesterId: number })[] = [];
  for (const semesterId of semesterIds) {
    boards.push({ ...await placementBoard({ ojtSemesterId: semesterId }, actor), ojtSemesterId: semesterId });
  }
  const boardBySemester = new Map(boards.map(board => [board.ojtSemesterId, board]));
  const items = roster.items.map(student => {
    const semesterBoard = student.ojtSemesterId === null ? undefined : boardBySemester.get(student.ojtSemesterId);
    const placement = semesterBoard?.items.find(item => item.id === student.id);
    const availability = coordinationAvailability({
      decision: placement?.decision ?? null,
      source: placement?.source ?? null,
      receivedAt: placement?.receivedAt ?? null,
      hasAssignment: placement?.hasAssignment ?? false,
      hasConfirmedPlace: placement?.hasConfirmedPlace ?? false,
      hasPendingJobApplication: placement?.hasPendingJobApplication,
      applicationStatus: placement?.applicationStatus,
      rejectionFromDeadline: placement?.rejectionFromDeadline,
      isActive: true,
      isFreshEligible: semesterBoard !== undefined,
    }, semesterBoard?.context ?? { roundCount: 0, unfinished: 1, applicationDeadlinePassed: false });
    return {
      ...placement,
      ...student,
      registrationId: student.registrationId ?? placement?.registrationId ?? null,
      registrationStatus: student.registrationStatus ?? placement?.registrationStatus ?? 'NOT_REGISTERED',
      hasAssignment: placement?.hasAssignment ?? false,
      needsFollowUp: placement?.needsFollowUp ?? false,
      canCoordinate: availability.canCoordinate,
      coordinationBlockedReason: student.ojtSemesterId === null
        ? 'Chưa xác định được kỳ OJT cho sinh viên.'
        : availability.coordinationBlockedReason,
    };
  });
  const board = params.ojtSemesterId === undefined ? undefined : boardBySemester.get(Number(params.ojtSemesterId));
  return {
    ...(board ?? {}),
    ...roster,
    items,
    semesterBoards: boards,
  };
}
