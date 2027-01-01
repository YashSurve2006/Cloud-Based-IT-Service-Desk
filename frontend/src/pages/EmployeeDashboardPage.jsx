import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, HardDrive, PlusCircle, RefreshCw, Ticket } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { ChartCard } from '../components/ChartCard';
import { ErrorState } from '../components/ErrorState';
import { PageHeader } from '../components/PageHeader';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../hooks/useAuth';
import { getEmployeeDashboard } from '../services/dashboardService';
import { ASSET_CATEGORY_LABELS, TICKET_STATUS_LABELS } from '../utils/constants';
import { extractApiErrorMessage, formatDate, formatDateTime } from '../utils/formatters';

const STATUS_COLORS = {
  OPEN: '#0ea5e9',
  ASSIGNED: '#6366f1',
  IN_PROGRESS: '#2563eb',
  RESOLVED: '#10b981',
  CLOSED: '#94a3b8',
  REOPENED: '#f59e0b',
};

export function EmployeeDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const result = await getEmployeeDashboard();
      setData(result);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Unable to load your IT portal summary.'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const kpis = data?.kpis;
  const statusChartData = (data?.charts?.ticketsByStatus || []).map((r) => ({
    ...r,
    label: TICKET_STATUS_LABELS[r.name] || r.name,
  }));

  return (
    <div>
      <PageHeader
        title="My IT Support Portal"
        description={`Hello, ${user?.fullName}. Live status of your support requests and issued IT equipment.`}
        badge={<StatusBadge variant="info" label="Live Portal" dot />}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={load}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <Link
              to="/tickets/new"
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-700"
            >
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              Create Ticket
            </Link>
          </div>
        }
      />

      {error ? (
        <ErrorState title="Portal unavailable" message={error} onRetry={load} />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="My Total Tickets" value={isLoading ? '...' : kpis?.totalTickets ?? 0} hint={`${kpis?.closedTickets ?? 0} closed`} icon={Ticket} tone="blue" />
            <StatCard label="Open / Active" value={isLoading ? '...' : (kpis?.openTickets ?? 0) + (kpis?.activeTickets ?? 0)} hint={`${kpis?.openTickets ?? 0} waiting assignment`} icon={Clock} tone="amber" />
            <StatCard label="Awaiting Confirmation" value={isLoading ? '...' : kpis?.awaitingConfirmation ?? 0} hint="Confirm close or reopen" icon={CheckCircle2} tone="emerald" />
            <StatCard label="My Assigned Assets" value={isLoading ? '...' : kpis?.assignedAssetsCount ?? 0} hint="Active hardware issued" icon={HardDrive} tone="slate" />
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <ChartCard
              title="My Tickets by Status"
              subtitle="Live breakdown of your submitted requests."
              isLoading={isLoading}
              isEmpty={!statusChartData.length}
              emptyText="Submit your first ticket to see your status breakdown."
              height={260}
            >
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={statusChartData} dataKey="count" nameKey="label" cx="50%" cy="48%" innerRadius={50} outerRadius={82} paddingAngle={3}>
                    {statusChartData.map((entry) => (
                      <Cell key={entry.name} fill={STATUS_COLORS[entry.name] || '#64748b'} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#cbd5e1', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </ChartCard>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card lg:col-span-2">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Recent Support Requests</h2>
                <Link to="/tickets" className="text-xs font-semibold text-brand-700 hover:underline">View all</Link>
              </div>
              {!data?.recentTickets?.length ? (
                <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 py-10 text-center text-xs text-slate-500">
                  No tickets submitted yet. Use <strong>Create Ticket</strong> to request IT support.
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {data.recentTickets.map((t) => (
                    <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs">
                      <div className="min-w-0">
                        <Link to={`/tickets/${t.id}`} className="font-mono font-semibold text-brand-700 hover:underline">
                          {t.ticketNumber}
                        </Link>
                        <p className="truncate font-medium text-slate-800">{t.title}</p>
                        <p className="text-slate-500">
                          {t.assigneeName ? `Assigned to ${t.assigneeName}` : 'Unassigned'} · Updated {formatDateTime(t.updatedAt)}
                        </p>
                      </div>
                      <StatusBadge variant={t.status} label={TICKET_STATUS_LABELS[t.status]} dot />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">My Assigned IT Equipment</h2>
              <Link to="/my-assets" className="text-xs font-semibold text-brand-700 hover:underline">Open My Assets</Link>
            </div>
            {!data?.assignedAssets?.length ? (
              <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 py-8 text-center text-xs text-slate-500">
                No IT hardware is currently assigned to your account.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {data.assignedAssets.map((a) => (
                  <div key={a.id} className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 text-xs">
                    <span className="font-mono font-semibold text-slate-800">{a.assetTag}</span>
                    <p className="mt-1 font-semibold text-slate-900">{a.assetName}</p>
                    <p className="text-slate-500">{ASSET_CATEGORY_LABELS[a.category]} · {a.brand} {a.model}</p>
                    <p className="mt-1 text-slate-400">Warranty: {formatDate(a.warrantyExpiry)}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
