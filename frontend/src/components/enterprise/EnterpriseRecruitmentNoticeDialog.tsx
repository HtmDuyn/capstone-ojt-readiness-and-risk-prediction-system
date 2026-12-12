import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Check, CheckCircle2, Info, ShieldQuestion, Trash2, X } from 'lucide-react';

type Tone = 'warning' | 'success' | 'danger' | 'info';
interface FeedbackOptions {
  message: string;
  title?: string;
  tone?: Tone;
  confirmLabel?: string;
}

interface Props extends FeedbackOptions {
  confirmation?: boolean;
  onConfirm?: () => void;
  onClose: () => void;
}

export function EnterpriseRecruitmentNoticeDialog({ message, title = 'Thông báo tuyển dụng', tone = 'warning', confirmation = false, confirmLabel = 'Đã hiểu', onConfirm, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const element = dialog.current;
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    element?.showModal();
    element?.querySelector<HTMLButtonElement>('[data-initial-focus]')?.focus();
    return () => { element?.close(); document.documentElement.style.overflow = previousOverflow; };
  }, []);

  const Icon = tone === 'success' ? CheckCircle2 : tone === 'danger' ? Trash2 : tone === 'info' ? Info : confirmation ? ShieldQuestion : AlertCircle;
  const buttonStyle = tone === 'danger' ? 'enterprise-dialog__button--danger' : 'enterprise-dialog__button--primary';

  return createPortal(<dialog ref={dialog} role="alertdialog" aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={`${id}-message`}
    className="enterprise-dialog max-w-md"
    onKeyDown={event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); }
    }}
    onKeyUp={event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose(); }
    }}
    onCancel={event => { event.preventDefault(); event.stopPropagation(); onClose(); }}>
    <div className="enterprise-dialog__frame">
      <header className="enterprise-dialog__header items-center">
        <h2 id={`${id}-title`}>{title}</h2>
        <button type="button" aria-label="Đóng thông báo" onClick={onClose} className="enterprise-dialog__button enterprise-dialog__close"><X size={18} /></button>
      </header>
      <div className="enterprise-dialog__body">
        <p id={`${id}-message`} className="enterprise-dialog__notice text-sm">
          <Icon size={20} className="enterprise-dialog__notice-icon" data-tone={tone} aria-hidden="true" />
          <span className="min-w-0 whitespace-pre-line [overflow-wrap:anywhere]">{message}</span>
        </p>
      </div>
      <footer className="enterprise-dialog__footer enterprise-dialog__actions">
        {confirmation && <button type="button" data-feedback-cancel data-initial-focus onClick={onClose} className="enterprise-dialog__button">Hủy</button>}
        <button type="button" data-feedback-confirm data-initial-focus={!confirmation || undefined} onClick={onConfirm ?? onClose} className={`enterprise-dialog__button ${buttonStyle}`}>
          {!confirmation && <Check size={16} />}{confirmLabel}
        </button>
      </footer>
    </div>
  </dialog>, document.body);
}

export function useEnterpriseRecruitmentFeedback() {
  const [feedback, setFeedback] = useState<(FeedbackOptions & { confirmation?: boolean }) | null>(null);
  const pending = useRef<((accepted: boolean) => void) | null>(null);
  useEffect(() => () => { pending.current?.(false); pending.current = null; }, []);

  const dismiss = useCallback(() => {
    const resolve = pending.current; pending.current = null;
    setFeedback(null); resolve?.(false);
  }, []);
  const accept = useCallback(() => {
    const resolve = pending.current; pending.current = null;
    setFeedback(null); resolve?.(true);
  }, []);
  const notify = useCallback((message: string, title = 'Thông báo tuyển dụng', tone: Tone = 'warning') => {
    pending.current?.(false); pending.current = null;
    setFeedback({ message, title, tone });
  }, []);
  const confirm = useCallback((options: FeedbackOptions) => {
    if (pending.current) return Promise.resolve(false);
    return new Promise<boolean>(resolve => {
      pending.current = resolve;
      setFeedback({ ...options, confirmation: true });
    });
  }, []);

  return { open: !!feedback, notify, confirm,
    dialog: feedback ? <EnterpriseRecruitmentNoticeDialog {...feedback} onClose={dismiss} onConfirm={accept} /> : null };
}
