import { readTransaction } from '../../../database/read-transaction';
import { studentRecruitmentAssignment } from '../../students/registrations/recruitment-assignment.service';
import { ownStudent } from '../student-context.service';

export const ownRecruitmentAssignment = (actor: Parameters<typeof ownStudent>[1]) =>
  readTransaction(async client =>
    studentRecruitmentAssignment(client, (await ownStudent(client, actor)).StudentID));
