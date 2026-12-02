import { ToastContainer } from 'react-toastify';

export function ActionToastContainer({ containerId, label }: { containerId: string; label: string }) {
  return <ToastContainer
    containerId={containerId}
    position="top-right"
    autoClose={4500}
    limit={3}
    newestOnTop
    aria-label={label}
    toastClassName="rounded-xl border border-slate-200 text-sm leading-relaxed text-slate-800"
  />;
}
