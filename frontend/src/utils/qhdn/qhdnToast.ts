import { showActionToast, type ActionToastType } from '@/utils/shared/actionToast';

export const qhdnToastContainerId = 'qhdn';

export function notifyQhdn(message: string, type: ActionToastType = 'success') {
  showActionToast(qhdnToastContainerId, message, type);
}
