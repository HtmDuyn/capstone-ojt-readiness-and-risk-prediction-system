import { showActionToast, type ActionToastType } from '@/utils/shared/actionToast';

export const studentToastContainerId = 'student';

export function notifyStudent(message: string, type: ActionToastType = 'success') {
  showActionToast(studentToastContainerId, message, type);
}
