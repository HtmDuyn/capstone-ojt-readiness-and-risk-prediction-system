import { toast } from 'react-toastify';

export type ActionToastType = 'success' | 'info' | 'warning' | 'error';

export function showActionToast(containerId: string, message: string, type: ActionToastType) {
  toast(message, {
    containerId,
    type,
    role: type === 'error' ? 'alert' : 'status',
    ...(type === 'warning' || type === 'error' ? { autoClose: 7000 } : {}),
  });
}
