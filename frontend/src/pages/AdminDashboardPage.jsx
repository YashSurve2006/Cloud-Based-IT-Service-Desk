import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  HardDrive,
  RefreshCw,
  ShieldAlert,
  Ticket,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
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
import { getAdminDashboard } from '../services/dashboardService';
import {
  ASSET_STATUS_LABELS,
  TICKET_CATEGORY_LABELS,
} from '../utils/constants';
import { extractApiErrorMessage, formatDateTime } from '../utils/formatters';

const PRIORITY_COLORS = {
  CRITICAL: '#e11d48',
  HIGH: '#ea580c',
  MEDIUM: '#f59e0b',
  LOW: '#64748b',
};

const ASSET_COLORS = {
  AVAILABLE: '#10b981',
  ASSIGNED: '#2563eb',
  IN_MAINTENANCE: '#f59e0b',
  RETIRED: '#94a3b8',
  LOST: '#e11d48',
};

const RANGE_OPTIONS = [7, 14, 30, 90];

export function AdminDashboardPage() {
  const { user } = useAuth();
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const result = await getAdminDashboard(days);
      setData(result);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Unable to load live dashboard analytics.'));
    } finally {
      setIsLoading(false);
    }
  }, [days]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const kpis = data?.kpis;
  const charts = data?.charts;
  const hasTrendData = Boolean(charts?.ticketTrend?.some((d) => d.created > 0 || d.resolved > 0));
  const categoryData = (charts?.ticketsByCategory || []).map((r) => ({
    ...r,
    label: TICKET_CATEGORY_LABELS[r.name] || r.name,
  }));
  const assetData = (charts?.assetsByStatus || []).map((r) => ({
    ...r,
    label: ASSET_STATUS_LABELS[r.name] || r.name,
  }));

  return (
    <div>
      <PageHeader
        title="Operations Overview"
        description={`Welcome, ${user?.fullName}. Live SQL-aggregated analytics across tickets, SLA compliance, assets, and incidents.`}
        badge={<StatusBadge variant="info" label="Live MySQL Data" dot />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shadow-sm" role="group" aria-label="Time window">
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setDays(opt)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    days === opt ? 'bg-navy-800 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {opt}d
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={loadDashboard}
              disabled={isLoading}
              aria-label="Refresh dashboard"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        }
      />

      {error ? (
        <ErrorState title="Dashboard analytics unavailable" message={error} onRetry={loadDashboard} />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <StatCard
              label="Total Tickets"
              value={isLoading ? '...' : kpis?.tickets.total ?? 0}
              hint={`${kpis?.tickets.open ?? 0} open · ${kpis?.tickets.unassigned ?? 0} unassigned`}
              icon={Ticket}
              tone="blue"
            />
            <StatCard
              label="In Progress"
              value={isLoading ? '...' : (kpis?.tickets.inProgress ?? 0) + (kpis?.tickets.assigned ?? 0)}
              hint={`${kpis?.tickets.reopened ?? 0} reopened`}
              icon={Activity}
              tone="slate"
            />
            <StatCard
              label="Overdue SLA"
              value={isLoading ? '...' : kpis?.tickets.overdue ?? 0}
              hint="Active tickets past SLA"
              icon={AlertTriangle}
              tone={(kpis?.tickets.overdue ?? 0) > 0 ? 'rose' : 'emerald'}
            />
            <StatCard
              label="SLA Compliance"
              value={
                isLoading
                  ? '...'
                  : kpis?.tickets.slaCompliancePct !== null && kpis?.tickets.slaCompliancePct !== undefined
                    ? `${kpis.tickets.slaCompliancePct}%`
                    : '—'
              }
              hint={`${kpis?.tickets.slaMet ?? 0}/${kpis?.tickets.slaMeasured ?? 0} met target`}
              icon={CheckCircle2}
              tone="emerald"
            />
            <StatCard
              label="Critical Incidents"
              value={isLoading ? '...' : kpis?.incidents.criticalActive ?? 0}
              hint={`${kpis?.incidents.active ?? 0} active total`}
              icon={ShieldAlert}
              tone={(kpis?.incidents.criticalActive ?? 0) > 0 ? 'rose' : 'slate'}
            />
            <StatCard
              label="IT Assets"
              value={isLoading ? '...' : kpis?.assets.total ?? 0}
              hint={`${kpis?.assets.available ?? 0} available · ${kpis?.assets.assigned ?? 0} assigned`}
              icon={HardDrive}
              tone="blue"
            />
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <ChartCard
                title={`Ticket Intake vs. Resolved (${days} days)`}
                subtitle="Daily volume computed live from created_at and resolved_at timestamps."
                isLoading={isLoading}
                isEmpty={!hasTrendData}
                emptyText="No ticket activity recorded in the selected date window yet."
                height={280}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={charts?.ticketTrend || []} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <defs>
                      <linearGradient id="createdFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563eb" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="resolvedFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#cbd5e1', fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Area type="monotone" dataKey="created" name="Created" stroke="#2563eb" strokeWidth={2} fill="url(#createdFill)" />
                    <Area type="monotone" dataKey="resolved" name="Resolved" stroke="#10b981" strokeWidth={2} fill="url(#resolvedFill)" />
                  </AreaChart>
                </ResponsiveContainer>
              </ChartCard>
            </div>

            <ChartCard
              title="Tickets by Priority"
              subtitle="Distribution across all tickets."
              isLoading={isLoading}
              isEmpty={!charts?.ticketsByPriority?.length}
              emptyText="No tickets available for priority analysis."
              height={280}
            >
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={charts?.ticketsByPriority || []}
                    dataKey="count"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    innerRadius={56}
                    outerRadius={88}
                    paddingAngle={3}
                  >
                    {(charts?.ticketsByPriority || []).map((entry) => (
                      <Cell key={entry.name} fill={PRIORITY_COLORS[entry.name] || '#64748b'} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#cbd5e1', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <ChartCard
              title="Technician Workload"
              subtitle={`Active assigned tickets vs. resolved in last ${days} days.`}
              isLoading={isLoading}
              isEmpty={!charts?.technicianWorkload?.length}
              emptyText="No active technicians found."
              height={260}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts?.technicianWorkload || []} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="fullName" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#cbd5e1', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="activeCount" name="Active" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="resolvedCount" name={`Resolved (${days}d)`} fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Tickets by Category"
              subtitle="Top support demand areas."
              isLoading={isLoading}
              isEmpty={!categoryData.length}
              emptyText="No tickets categorized yet."
              height={260}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryData} layout="vertical" margin={{ top: 4, right: 16, left: 24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                  <YAxis type="category" dataKey="label" width={110} tick={{ fontSize: 11, fill: '#475569' }} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#cbd5e1', fontSize: 12 }} />
                  <Bar dataKey="count" name="Tickets" fill="#0f172a" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <ChartCard
              title="IT Assets by Status"
              subtitle={`${kpis?.assets.warrantyExpiring30 ?? 0} warranty expiring within 30d.`}
              isLoading={isLoading}
              isEmpty={!assetData.length}
              emptyText="No IT assets registered yet."
              height={240}
            >
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={assetData} dataKey="count" nameKey="label" cx="50%" cy="48%" innerRadius={48} outerRadius={78} paddingAngle={3}>
                    {assetData.map((entry) => (
                      <Cell key={entry.name} fill={ASSET_COLORS[entry.name] || '#64748b'} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#cbd5e1', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Incidents by Severity"
              subtitle="All logged infrastructure incidents."
              isLoading={isLoading}
              isEmpty={!charts?.incidentsBySeverity?.length}
              emptyText="No incidents recorded yet."
              height={240}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts?.incidentsBySeverity || []} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#cbd5e1', fontSize: 12 }} />
                  <Bar dataKey="count" name="Incidents" radius={[4, 4, 0, 0]}>
                    {(charts?.incidentsBySeverity || []).map((entry) => (
                      <Cell key={entry.name} fill={PRIORITY_COLORS[entry.name] || '#64748b'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <section className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-card">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Recent Activity</h2>
                  <p className="text-xs text-slate-500">
                    {kpis?.users.active ?? 0} active users ({kpis?.users.technicians ?? 0} techs)
                  </p>
                </div>
                <Link to="/admin/activity-logs" className="text-xs font-semibold text-brand-700 hover:underline">
                  View all
                </Link>
              </div>
              {isLoading ? (
                <div className="space-y-3">
                  {Array.from({ length: 5 }).map((_, idx) => (
                    <div key={idx} className="h-9 animate-pulse rounded bg-slate-100" />
                  ))}
                </div>
              ) : !data?.recentActivity?.length ? (
                <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-xs text-slate-500">
                  No activity log entries recorded yet.
                </div>
              ) : (
                <ul className="max-h-[240px] space-y-2.5 overflow-y-auto pr-1 text-xs">
                  {data.recentActivity.map((item) => (
                    <li key={item.id} className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-semibold text-slate-700">{item.action}</span>
                        <span className="text-[10px] text-slate-400">{formatDateTime(item.createdAt)}</span>
                      </div>
                      <p className="mt-0.5 text-slate-600">{item.description}</p>
                      <p className="mt-0.5 text-[10px] text-slate-400">{item.actorName}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {data?.infrastructure ? (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Enterprise Infrastructure &amp; Directory Overview</h2>
                <div className="flex flex-wrap gap-3 text-xs">
                  <Link to="/directory" className="font-semibold text-brand-700 hover:underline">Employee Directory</Link>
                  <Link to="/software" className="font-semibold text-brand-700 hover:underline">Software</Link>
                  <Link to="/m365-licenses" className="font-semibold text-brand-700 hover:underline">Microsoft 365</Link>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                {[
                  ['Total Employees', data.infrastructure.kpis.totalEmployees],
                  ['Laptops', data.infrastructure.kpis.totalLaptops],
                  ['Desktops', data.infrastructure.kpis.totalDesktops],
                  ['Workstations', data.infrastructure.kpis.totalWorkstations],
                  ['Unassigned Devices', data.infrastructure.kpis.unassignedDevices],
                  ['Maintenance', data.infrastructure.kpis.maintenanceDevices],
                  ['Software Seats', `${data.infrastructure.kpis.assignedSoftwareLicenses}/${data.infrastructure.kpis.totalSoftwareLicenses}`],
                  ['M365 E1 Users', data.infrastructure.kpis.m365E1Users],
                  ['M365 E3 Users', data.infrastructure.kpis.m365E3Users],
                  ['M365 E5 Users', data.infrastructure.kpis.m365E5Users],
                  ['Locked AD Accounts', data.infrastructure.kpis.lockedAdAccounts],
                  ['Disabled AD Accounts', data.infrastructure.kpis.disabledAdAccounts],
                ].map(([label, val]) => (
                  <div key={label} className="rounded-xl border border-slate-200 bg-white px-3.5 py-3 shadow-card">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
                    <p className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">{val ?? 0}</p>
                  </div>
                ))}
              </div>
              <div className="grid gap-5 lg:grid-cols-3">
                <ChartCard title="Device Distribution" subtitle="By category" isLoading={isLoading} isEmpty={!data.infrastructure.charts.deviceDistribution?.length} emptyText="No devices yet." height={220}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.infrastructure.charts.deviceDistribution || []} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#2563eb" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>
                <ChartCard title="OS Distribution" subtitle="Endpoints by OS" isLoading={isLoading} isEmpty={!data.infrastructure.charts.osDistribution?.length} emptyText="No OS info recorded yet." height={220}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.infrastructure.charts.osDistribution || []} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#0f172a" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>
                <ChartCard title="Department Device Allocation" subtitle="Assigned/tagged departments" isLoading={isLoading} isEmpty={!data.infrastructure.charts.departmentAllocation?.length} emptyText="No department allocations yet." height={220}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.infrastructure.charts.departmentAllocation || []} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#10b981" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>
              </div>
              <div className="grid gap-5 lg:grid-cols-2">
                <ChartCard title="Software License Utilization" subtitle="Assigned vs. available seats" isLoading={isLoading} isEmpty={!data.infrastructure.charts.softwareUtilization?.length} emptyText="No software catalog products yet." height={220}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.infrastructure.charts.softwareUtilization || []} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="assigned" stackId="a" name="Assigned" fill="#2563eb" />
                      <Bar dataKey="available" stackId="a" name="Available" fill="#cbd5e1" />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>
                <ChartCard title="Microsoft 365 License Distribution" subtitle="E1 / E3 / E5 seat allocation" isLoading={isLoading} isEmpty={!data.infrastructure.charts.m365Distribution?.length} emptyText="No M365 plans loaded." height={220}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.infrastructure.charts.m365Distribution || []} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="assigned" stackId="a" name="Assigned" fill="#0f172a" />
                      <Bar dataKey="available" stackId="a" name="Available" fill="#10b981" />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-xs text-slate-600 shadow-card">
            <span className="inline-flex items-center gap-2">
              <Users className="h-4 w-4 text-brand-600" />
              Active accounts: <strong className="text-slate-900">{kpis?.users.active ?? 0}</strong> ({kpis?.users.employees ?? 0} employees, {kpis?.users.technicians ?? 0} technicians)
            </span>
            <div className="flex flex-wrap gap-3">
              <Link to="/admin/users" className="font-semibold text-brand-700 hover:underline">Manage Users</Link>
              <Link to="/admin/settings" className="font-semibold text-brand-700 hover:underline">SLA &amp; System Settings</Link>
              <Link to="/tickets?overdue=true" className="font-semibold text-rose-700 hover:underline">Overdue Tickets</Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
