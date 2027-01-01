const VARIANT_STYLES = {
  active: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
  inactive: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20',
  ADMIN: 'bg-navy-800 text-white ring-1 ring-inset ring-navy-700',
  TECHNICIAN: 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-600/20',
  EMPLOYEE: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-600/15',
  warning: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20',
  info: 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/20',
  neutral: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-500/20',
  // Ticket statuses
  OPEN: 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/20',
  ASSIGNED: 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-600/20',
  IN_PROGRESS: 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-600/25',
  RESOLVED: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
  CLOSED: 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-500/20',
  REOPENED: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/25',
  // Priorities
  LOW: 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-500/15',
  MEDIUM: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20',
  HIGH: 'bg-orange-50 text-orange-700 ring-1 ring-inset ring-orange-600/25',
  CRITICAL: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/30',
  // Asset statuses
  AVAILABLE: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
  IN_MAINTENANCE: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/25',
  RETIRED: 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-500/20',
  LOST: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/30',
  // Incident statuses
  INVESTIGATING: 'bg-orange-50 text-orange-700 ring-1 ring-inset ring-orange-600/25',
  IDENTIFIED: 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-600/20',
  MONITORING: 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/20',
};

const DOT_STYLES = {
  active: 'bg-emerald-500',
  inactive: 'bg-rose-500',
  warning: 'bg-amber-500',
  info: 'bg-sky-500',
  neutral: 'bg-slate-400',
  OPEN: 'bg-sky-500',
  ASSIGNED: 'bg-indigo-500',
  IN_PROGRESS: 'bg-brand-600',
  RESOLVED: 'bg-emerald-500',
  CLOSED: 'bg-slate-400',
  REOPENED: 'bg-amber-500',
  LOW: 'bg-slate-400',
  MEDIUM: 'bg-amber-500',
  HIGH: 'bg-orange-500',
  CRITICAL: 'bg-rose-600',
  AVAILABLE: 'bg-emerald-500',
  IN_MAINTENANCE: 'bg-amber-500',
  RETIRED: 'bg-slate-400',
  LOST: 'bg-rose-600',
  INVESTIGATING: 'bg-orange-500',
  IDENTIFIED: 'bg-indigo-500',
  MONITORING: 'bg-sky-500',
};

export function StatusBadge({ variant = 'neutral', label, dot = false, className = '' }) {
  const style = VARIANT_STYLES[variant] || VARIANT_STYLES.neutral;
  const dotStyle = DOT_STYLES[variant];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${style} ${className}`}
    >
      {dot && dotStyle ? <span className={`h-1.5 w-1.5 rounded-full ${dotStyle}`} aria-hidden="true" /> : null}
      {label}
    </span>
  );
}
