import { showActionToast, type ActionToastType } from '@/utils/shared/actionToast';

export const enterpriseToastContainerId = 'enterprise';

export function notifyEnterprise(message: string, type: ActionToastType = 'success') {
  showActionToast(enterpriseToastContainerId, message, type);
}
