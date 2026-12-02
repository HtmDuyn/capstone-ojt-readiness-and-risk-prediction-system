import { toast } from 'react-toastify';

export const qhdnToastContainerId = 'qhdn';

export function notifyQhdn(message: string, type: 'success' | 'info' | 'warning' | 'error' = 'success') {
  toast(message, {
    containerId: qhdnToastContainerId,
    type,
    role: type === 'error' ? 'alert' : 'status',
    ...(type === 'warning' || type === 'error' ? { autoClose: 7000 } : {}),
  });
}
