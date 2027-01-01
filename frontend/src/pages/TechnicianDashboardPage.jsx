import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, HardDrive, Inbox, RefreshCw, ShieldAlert, Ticket } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartCard } from '../components/ChartCard';
import { ErrorState } from '../components/ErrorState';
import { PageHeader } from '../components/PageHeader';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../hooks/useAuth';
import { getTechnicianDashboard } from '../services/dashboardService';
import { INCIDENT_SEVERITY_LABELS, TICKET_PRIORITY_LABELS, TICKET_STATUS_LABELS } from '../utils/constants';
import { extractApiErrorMessage, formatDateTime } from '../utils/formatters';

const PRIORITY_COLORS = { CRITICAL: '#e11d48', HIGH: '#ea580c', MEDIUM: '#f59e0b', LOW: '#64748b' };

export function TechnicianDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const result = await getTechnicianDashboard(14);
      setData(result);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Unable to load workbench analytics.'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const kpis = data?.kpis;
  const hasTrend = Boolean(data?.charts?.workloadTrend?.some((d) => d.created > 0 || d.resolved > 0));

  return (
    <div>
      <PageHeader
        title="Technician Workbench"
        description={`Signed in as ${user?.fullName}${user?.department ? ` · ${user.department}` : ''}.`}
        badge={<StatusBadge variant="info" label="Live Workload" dot />}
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
              to="/tickets?scope=queue"
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-700"
            >
              <Inbox className="h-4 w-4" aria-hidden="true" />
              Open Queue ({kpis?.openQueueCount ?? 0})
            </Link>
          </div>
        }
      />

      {error ? (
        <ErrorState title="Workbench unavailable" message={error} onRetry={load} />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard label="Assigned Active" value={isLoading ? '...' : (kpis?.assignedPending ?? 0) + (kpis?.inProgress ?? 0) + (kpis?.reopened ?? 0)} hint={`${kpis?.inProgress ?? 0} in progress · ${kpis?.reopened ?? 0} reopened`} icon={Ticket} tone="blue" />
            <StatCard label="Overdue SLA" value={isLoading ? '...' : kpis?.overdue ?? 0} hint="Needs immediate action" icon={AlertTriangle} tone={(kpis?.overdue ?? 0) > 0 ? 'rose' : 'emerald'} />
            <StatCard label="Resolved (30d)" value={isLoading ? '...' : kpis?.resolvedLast30Days ?? 0} hint="Completed by you" icon={CheckCircle2} tone="emerald" />
            <StatCard label="Assigned Incidents" value={isLoading ? '...' : kpis?.activeIncidents ?? 0} hint={`${kpis?.criticalActiveIncidents ?? 0} critical`} icon={ShieldAlert} tone={(kpis?.criticalActiveIncidents ?? 0) > 0 ? 'rose' : 'slate'} />
            <StatCard label="Assets Directory" value={isLoading ? '...' : kpis?.assetsDirectoryCount ?? 0} hint="Read-only lookup" icon={HardDrive} tone="slate" />
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <ChartCard
                title="My 14-Day Ticket Activity"
                subtitle="Assigned intake vs. resolved output."
                isLoading={isLoading}
                isEmpty={!hasTrend}
                emptyText="No assigned ticket movement in the last 14 days."
                height={250}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data?.charts?.workloadTrend || []} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#cbd5e1', fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Area type="monotone" dataKey="created" name="Assigned" stroke="#2563eb" fill="#2563eb" fillOpacity={0.14} strokeWidth={2} />
                    <Area type="monotone" dataKey="resolved" name="Resolved" stroke="#10b981" fill="#10b981" fillOpacity={0.16} strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </ChartCard>
            </div>

            <ChartCard
              title="Active Priority Mix"
              subtitle="Your open assigned workload."
              isLoading={isLoading}
              isEmpty={!data?.charts?.activeByPriority?.length}
              emptyText="You have no active assigned tickets."
              height={250}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.charts?.activeByPriority || []} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#cbd5e1', fontSize: 12 }} />
                  <Bar dataKey="count" name="Tickets" radius={[4, 4, 0, 0]}>
                    {(data?.charts?.activeByPriority || []).map((entry) => (
                      <Cell key={entry.name} fill={PRIORITY_COLORS[entry.name] || '#64748b'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Upcoming SLA Deadlines</h2>
                <Link to="/tickets" className="text-xs font-semibold text-brand-700 hover:underline">All my tickets</Link>
              </div>
              {!data?.dueSoonTickets?.length ? (
                <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 py-8 text-center text-xs text-slate-500">
                  No active assigned tickets right now.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {data.dueSoonTickets.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <Link to={`/tickets/${t.id}`} className="font-mono font-semibold text-brand-700 hover:underline">
                          {t.ticketNumber}
                        </Link>
                        <p className="truncate font-medium text-slate-800">{t.title}</p>
                        <p className={t.isOverdue ? 'font-semibold text-rose-600' : 'text-slate-500'}>
                          {t.isOverdue ? 'Overdue · ' : 'Due '}{formatDateTime(t.dueAt)}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <StatusBadge variant={t.priority} label={TICKET_PRIORITY_LABELS[t.priority]} />
                        <StatusBadge variant={t.status} label={TICKET_STATUS_LABELS[t.status]} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">My Active Incidents</h2>
                <Link to="/incidents" className="text-xs font-semibold text-brand-700 hover:underline">View all</Link>
              </div>
              {!data?.activeIncidents?.length ? (
                <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 py-8 text-center text-xs text-slate-500">
                  No active incidents assigned to you.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {data.activeIncidents.map((inc) => (
                    <li key={inc.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <Link to={`/incidents/${inc.id}`} className="font-mono font-semibold text-brand-700 hover:underline">
                          {inc.incidentNumber}
                        </Link>
                        <p className="truncate font-medium text-slate-800">{inc.title}</p>
                        <p className="text-slate-500">{inc.affectedService || 'Infrastructure'}</p>
                      </div>
                      <StatusBadge variant={inc.severity} label={INCIDENT_SEVERITY_LABELS[inc.severity]} dot />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
