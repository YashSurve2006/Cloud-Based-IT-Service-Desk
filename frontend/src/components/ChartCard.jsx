export function ChartCard({ title, subtitle, action, isLoading = false, isEmpty = false, emptyText = 'No records available yet.', height = 260, children }) {
  return (
    <section className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-card">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
          {subtitle ? <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p> : null}
        </div>
        {action}
      </div>

      {isLoading ? (
        <div
          className="animate-pulse rounded-lg bg-slate-100"
          style={{ height }}
          aria-hidden="true"
        />
      ) : isEmpty ? (
        <div
          className="flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 text-center text-xs text-slate-500"
          style={{ height }}
        >
          {emptyText}
        </div>
      ) : (
        <div style={{ width: '100%', height }}>{children}</div>
      )}
    </section>
  );
}
