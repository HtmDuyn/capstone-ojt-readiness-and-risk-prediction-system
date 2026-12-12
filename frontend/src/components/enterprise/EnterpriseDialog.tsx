import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export function EnterpriseDialog({ title, children, onClose, busy = false, wide = false, appearance, footer }: {
  title: string; children: ReactNode; onClose: () => void; busy?: boolean;
  wide?: boolean;
  appearance?: 'enterprise';
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    return () => { dialog.close(); document.body.style.overflow = previous; };
  }, []);
  return createPortal(
    <dialog ref={ref} aria-label={title}
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}
      className={appearance === 'enterprise'
        ? `enterprise-dialog ${wide ? 'max-w-5xl' : 'max-w-2xl'}`
        : `m-auto max-h-[90dvh] w-[calc(100%-2rem)] ${wide ? 'max-w-5xl' : 'max-w-3xl'} overflow-y-auto rounded-3xl bg-white p-0 text-slate-800 shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm`}>
      <div className={appearance === 'enterprise' ? 'enterprise-dialog__frame' : 'p-5 sm:p-7'}>
        <div className={appearance === 'enterprise' ? 'enterprise-dialog__header' : 'mb-5 flex items-start justify-between gap-4'}>
          <h2 className="text-xl font-bold text-slate-900">{title}</h2>
          <button type="button" autoFocus disabled={busy} onClick={onClose} aria-label="Đóng cửa sổ" className={appearance === 'enterprise' ? 'enterprise-dialog__button enterprise-dialog__close' : 'rounded-full p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50'}><X size={20} /></button>
        </div>
        {appearance === 'enterprise' ? <div className="enterprise-dialog__body">{children}</div> : children}
        {footer && <footer className={appearance === 'enterprise' ? 'enterprise-dialog__footer enterprise-dialog__actions' : undefined}>{footer}</footer>}
      </div>
    </dialog>, document.body,
  );
}
