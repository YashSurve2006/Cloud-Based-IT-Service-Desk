import { useCallback, useEffect, useState } from 'react';
import { KeyRound, Lock, Search, Unlock, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge } from '../components/StatusBadge';
import { listDirectoryEmployees } from '../services/enterpriseService';
import { extractApiErrorMessage } from '../utils/formatters';

export function EmployeeDirectoryPage() {
  const [employees, setEmployees] = useState([]);
  const [connectorStatus, setConnectorStatus] = useState(null);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, totalItems: 0 });
  const [search, setSearch] = useState('');
  const [adFilter, setAdFilter] = useState('');
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const params = { page, limit: 20 };
      if (search.trim()) params.search = search.trim();
      if (adFilter === 'locked') params.adLocked = 'true';
      if (adFilter === 'disabled') params.adEnabled = 'false';
      const res = await listDirectoryEmployees(params);
      setEmployees(res.employees);
      setConnectorStatus(res.connectorStatus);
      setMeta(res.meta);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Could not load employee directory.'));
    } finally {
      setIsLoading(false);
    }
  }, [page, search, adFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const isLocalOnly = !connectorStatus?.activeDirectory?.liveConfigured;

  return (
    <div>
      <PageHeader
        title="Employee Directory & Active Directory"
        description="View corporate identities, AD/Entra status, assigned devices, Microsoft 365 plans, and authorized reset actions."
        badge={<span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700">{meta.totalItems} employees</span>}
        actions={
          <Link to="/directory/password-resets" className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700">
            <KeyRound className="h-3.5 w-3.5" /> Password Reset Center
          </Link>
        }
      />

      {isLocalOnly ? (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          <strong>Directory Mode: Locally Managed.</strong> No live Active Directory or Microsoft Entra ID connector is configured; records below reflect local CloudDesk directory metadata only.
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-card">
        <div className="relative min-w-[240px] flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search name, email, employee ID, AD username..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm focus:border-brand-500"
          />
        </div>
        <select
          value={adFilter}
          onChange={(e) => { setAdFilter(e.target.value); setPage(1); }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
        >
          <option value="">All AD Account States</option>
          <option value="locked">Locked Accounts</option>
          <option value="disabled">Disabled Accounts</option>
        </select>
      </div>

      {isLoading ? (
        <LoadingSpinner label="Loading employee directory..." />
      ) : error ? (
        <ErrorState title="Directory unavailable" message={error} onRetry={load} />
      ) : employees.length === 0 ? (
        <EmptyState icon={Users} title="No employees found" description="Try adjusting your search or filter." />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-50 text-left font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Department / Designation</th>
                  <th className="px-4 py-3">AD / UPN</th>
                  <th className="px-4 py-3">AD Status</th>
                  <th className="px-4 py-3">M365 Plan</th>
                  <th className="px-4 py-3">Devices</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <Link to={`/directory/employees/${emp.id}`} className="font-semibold text-slate-900 hover:text-brand-700 hover:underline">
                        {emp.fullName}
                      </Link>
                      <p className="font-mono text-[11px] text-slate-500">{emp.employeeCode} · {emp.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{emp.department || '—'}</p>
                      <p className="text-slate-500">{emp.designation || emp.roleName}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                      <p>{emp.directory.adUsername || 'Not linked'}</p>
                      <p className="text-slate-400">{emp.directory.upn}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge
                          variant={emp.directory.accountEnabled ? 'RESOLVED' : 'CLOSED'}
                          label={emp.directory.accountEnabled ? 'Enabled' : 'Disabled'}
                        />
                        {emp.directory.accountLocked ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                            <Lock className="h-3 w-3" /> Locked
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                            <Unlock className="h-3 w-3" /> Unlocked
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{emp.m365PlanName || <span className="italic text-slate-400">None</span>}</td>
                    <td className="px-4 py-3 font-mono font-semibold text-slate-800 tabular-nums">{emp.assignedAssetCount}</td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={`/directory/employees/${emp.id}`}
                        className="inline-flex whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Open IT Profile
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {meta.totalPages > 1 ? (
            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
              <span>Page {meta.page} of {meta.totalPages}</span>
              <div className="flex gap-2">
                <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded border px-3 py-1 disabled:opacity-50">Prev</button>
                <button type="button" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)} className="rounded border px-3 py-1 disabled:opacity-50">Next</button>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
