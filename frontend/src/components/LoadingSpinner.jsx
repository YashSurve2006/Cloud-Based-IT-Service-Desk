import { Loader2 } from 'lucide-react';

export function LoadingSpinner({ label = 'Loading...', fullScreen = false, size = 'md' }) {
  const sizes = {
    sm: 'h-4 w-4',
    md: 'h-6 w-6',
    lg: 'h-8 w-8',
  };

  const spinner = (
    <div className="flex flex-col items-center justify-center gap-2.5 text-slate-600" role="status" aria-live="polite">
      <Loader2 className={`${sizes[size] || sizes.md} animate-spin text-brand-600`} />
      {label ? <span className="text-sm font-medium">{label}</span> : null}
    </div>
  );

  if (fullScreen) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        {spinner}
      </div>
    );
  }

  return <div className="flex items-center justify-center py-12">{spinner}</div>;
}
