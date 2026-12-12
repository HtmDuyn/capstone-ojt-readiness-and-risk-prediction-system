import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ClipboardCheck, X } from 'lucide-react';
import { educationDialogBodyClass, educationDialogCloseClass, educationDialogFooterClass, educationDialogHeaderClass, educationDialogPanelClass, educationDialogTitleClass } from '@/components/education/EducationFormUi';
import { educationSecondaryButtonClass } from '@/components/education/EducationWorkspaceUi';

export function StudentDialog({ title, children, onClose, busy = false, wide = false, variant = 'default' }: {
  title: string; children: ReactNode; onClose: () => void; busy?: boolean;
  wide?: boolean;
  variant?: 'default' | 'education';
}) {
  const isEducation = variant === 'education';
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
      className={isEducation ? `${educationDialogPanelClass} m-auto !w-[calc(100%-1.5rem)] ${wide ? 'max-w-5xl' : 'max-w-3xl'} p-0 [&:not([open])]:hidden backdrop:bg-slate-950/55 backdrop:backdrop-blur-[2px] sm:!w-[calc(100%-2.5rem)]` : `m-auto max-h-[90dvh] w-[calc(100%-2rem)] ${wide ? 'max-w-5xl' : 'max-w-3xl'} overflow-y-auto rounded-3xl bg-white p-0 text-slate-800 shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm`}>
      {isEducation ? <>
        <header className={educationDialogHeaderClass}>
          <div className="flex min-w-0 items-start gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-2xl border border-orange-100 bg-white text-orange-600"><ClipboardCheck size={21} aria-hidden="true" /></span><h2 className={`${educationDialogTitleClass} min-w-0 pt-1.5`}>{title}</h2></div>
          <button type="button" autoFocus disabled={busy} onClick={onClose} aria-label="Đóng cửa sổ" className={educationDialogCloseClass}><X size={20} /></button>
        </header>
        <div className={educationDialogBodyClass}>{children}</div>
        <footer className={educationDialogFooterClass}><button type="button" disabled={busy} onClick={onClose} className={educationSecondaryButtonClass}>Đóng</button></footer>
      </> : <div className="p-5 sm:p-7">
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 className="text-xl font-bold text-slate-900">{title}</h2>
          <button type="button" autoFocus disabled={busy} onClick={onClose} aria-label="Đóng cửa sổ" className="rounded-full p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50"><X size={20} /></button>
        </div>
        {children}
      </div>}
    </dialog>, document.body,
  );
}
