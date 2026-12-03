import { readTransaction } from '../../../database/read-transaction';
import type { Actor } from "../../../shared/actor.types";
import { inputError as invalid } from '../../../shared/errors';
import { positiveId } from '../../../shared/validation/primitives';
import { staff } from '../../ojt-catalog/staff.policy';
import type { Row } from "../../ojt-registration/windows/window.types";
import { findStudentDossier } from './student-profile.repository';

export async function studentDossier(studentId: number, params: Row, actor: Actor) {
  staff(actor);
  const id = positiveId(studentId, 'studentId');
  for (const key of Object.keys(params)) {
    if (key !== 'ojtSemesterId') throw invalid('Unknown profile parameter: ' + key);
  }
  const semesterId = positiveId(params.ojtSemesterId, 'ojtSemesterId');
  return readTransaction(async client => {
    const student = await findStudentDossier(client, id, semesterId);
    if (!student) throw invalid('Không tìm thấy sinh viên trong danh sách OJT của học kỳ này.', 404, 'STUDENT_NOT_FOUND');
    return student;
  });
}
