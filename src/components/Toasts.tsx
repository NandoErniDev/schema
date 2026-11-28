import { CheckIcon, WarningIcon, XIcon } from './Icons';

export type ToastTone = 'success' | 'info' | 'warning' | 'error';

export interface ToastMessage {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastsProps {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}

export function Toasts({ toasts, onDismiss }: ToastsProps) {
  if (toasts.length === 0) return null;
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className="toast" data-tone={toast.tone}>
          <span className="toast__icon">
            {toast.tone === 'success' ? <CheckIcon size={13} /> : <WarningIcon size={13} />}
          </span>
          <span>{toast.message}</span>
          <button type="button" className="toast__close" onClick={() => onDismiss(toast.id)} aria-label="Dismiss">
            <XIcon size={12} />
          </button>
        </div>
      ))}
    </div>
  );
}
