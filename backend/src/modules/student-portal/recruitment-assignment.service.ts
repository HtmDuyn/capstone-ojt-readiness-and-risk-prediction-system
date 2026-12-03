import { studentRecruitmentAssignment } from '../students/recruitment-assignment.service';
import { readTransaction } from '../../database/read-transaction';
import { ownStudent } from './shared';

export const ownRecruitmentAssignment = (actor: Parameters<typeof ownStudent>[1]) =>
  readTransaction(async client =>
    studentRecruitmentAssignment(client, (await ownStudent(client, actor)).StudentID));
