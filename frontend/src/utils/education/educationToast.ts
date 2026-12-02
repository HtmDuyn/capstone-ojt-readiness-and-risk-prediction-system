import { showActionToast, type ActionToastType } from '@/utils/shared/actionToast';

export const educationToastContainerId = 'education';

export function notifyEducation(message: string, type: ActionToastType = 'success') {
  showActionToast(educationToastContainerId, message, type);
}
