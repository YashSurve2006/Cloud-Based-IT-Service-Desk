import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import { useToast } from '../hooks/useToast';

const TOAST_STYLES = {
  success: { border: 'border-emerald-200', icon: CheckCircle2, iconColor: 'text-emerald-600' },
  error: { border: 'border-rose-200', icon: AlertCircle, iconColor: 'text-rose-600' },
  warning: { border: 'border-amber-200', icon: TriangleAlert, iconColor: 'text-amber-600' },
  info: { border: 'border-brand-200', icon: Info, iconColor: 'text-brand-600' },
};

export function ToastContainer() {
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((item) => {
        const cfg = TOAST_STYLES[item.type] || TOAST_STYLES.info;
        const Icon = cfg.icon;
        return (
          <div
            key={item.id}
            className={`flex items-start gap-3 rounded-xl border ${cfg.border} bg-white p-3.5 shadow-elevated`}
            role="status"
          >
            <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${cfg.iconColor}`} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              {item.title ? <p className="text-sm font-semibold text-slate-900">{item.title}</p> : null}
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{item.message}</p>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(item.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
