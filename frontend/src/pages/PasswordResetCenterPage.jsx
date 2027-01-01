import { useCallback, useEffect, useState } from 'react';
import { KeyRound, Search, Unlock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ErrorState } from '../components/ErrorState';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../hooks/useToast';
import {
  listDirectoryEmployees,
  listPasswordResetAudit,
  resetEmployeePassword,
  unlockEmployeeAccount,
} from '../services/enterpriseService';
import { extractApiErrorMessage, formatDateTime } from '../utils/formatters';

export function PasswordResetCenterPage() {
  const { toast } = useToast();
  const [employees, setEmployees] = useState([]);
  const [audits, setAudits] = useState([]);
  const [connector, setConnector] = useState(null);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const [target, setTarget] = useState(null);
  const [op, setOp] = useState('reset');
  const [reason, setReason] = useState('');
  const [forceChange, setForceChange] = useState(true);
  const [allowSim, setAllowSim] = useState(false);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const [empRes, audRes] = await Promise.all([
        listDirectoryEmployees({ limit: 50, search: search.trim() || undefined }),
        listPasswordResetAudit({ limit: 30 }),
      ]);
      setEmployees(empRes.employees);
      setConnector(empRes.connectorStatus?.activeDirectory);
      setAudits(audRes.audits);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Could not load Password Reset Center.'));
    } finally {
      setIsLoading(false);
    }
  }, [search]);

  useEffect(() => { load(); }, [load]);

  async function execute(e) {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    try {
      const res =
        op === 'reset'
          ? await resetEmployeePassword(target.id, { reason: reason.trim(), forceChangeNextLogin: forceChange, allowSimulation: allowSim })
          : await unlockEmployeeAccount(target.id, { reason: reason.trim(), allowSimulation: allowSim });
      setResult(res);
      toast.info(`Operation recorded [${res.status}].`);
      await load();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Operation denied or failed.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Password Reset Center"
        description="Authorized Active Directory password resets, account unlocks, and full operation audit trail."
      />

      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
        <strong>Connector Mode: {connector?.mode || 'UNAVAILABLE'}.</strong> CloudDesk never stores plaintext passwords or simulates live AD resets silently. Every operation is logged to the audit table below.
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
        <div className="relative mb-4 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search employee by name, email, ID, or AD username..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm focus:border-brand-500"
          />
        </div>

        {isLoading ? <LoadingSpinner label="Loading accounts..." /> : error ? <ErrorState message={error} onRetry={load} /> : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-50 text-left font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Employee</th>
                  <th className="px-3 py-2">AD Username</th>
                  <th className="px-3 py-2">Account State</th>
                  <th className="px-3 py-2 text-right">Authorized Operations</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employees.map((emp) => (
                  <tr key={emp.id}>
                    <td className="px-3 py-2.5">
                      <Link to={`/directory/employees/${emp.id}`} className="font-semibold text-brand-700 hover:underline">{emp.fullName}</Link>
                      <p className="text-[11px] text-slate-500">{emp.employeeCode} · {emp.email}</p>
                    </td>
                    <td className="px-3 py-2.5 font-mono">{emp.directory.adUsername || 'Not linked'}</td>
                    <td className="px-3 py-2.5">
                      <StatusBadge variant={emp.directory.accountLocked ? 'CRITICAL' : emp.directory.accountEnabled ? 'RESOLVED' : 'CLOSED'} label={emp.directory.accountLocked ? 'Locked' : emp.directory.accountEnabled ? 'Enabled' : 'Disabled'} />
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="inline-flex gap-2">
                        <button type="button" onClick={() => { setTarget(emp); setOp('reset'); setReason(''); setResult(null); }} className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-700">
                          <KeyRound className="h-3.5 w-3.5" /> Reset
                        </button>
                        <button type="button" onClick={() => { setTarget(emp); setOp('unlock'); setReason(''); setResult(null); }} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                          <Unlock className="h-3.5 w-3.5" /> Unlock
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Audit History */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Privileged Reset &amp; Unlock Audit History</h2>
        {audits.length === 0 ? (
          <p className="text-xs text-slate-500">No operations logged yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-50 text-left font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Operation</th>
                  <th className="px-3 py-2">Target</th>
                  <th className="px-3 py-2">Status / Mode</th>
                  <th className="px-3 py-2">Performed By</th>
                  <th className="px-3 py-2">Reason</th>
                  <th className="px-3 py-2">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {audits.map((a) => (
                  <tr key={a.id}>
                    <td className="px-3 py-2 font-semibold">{a.operationType}</td>
                    <td className="px-3 py-2">{a.targetUser ? `${a.targetUser.fullName} (${a.targetUser.employeeCode})` : a.targetAsset?.assetTag || '—'}</td>
                    <td className="px-3 py-2 font-mono text-[11px]">{a.executionStatus} · {a.connectorMode}</td>
                    <td className="px-3 py-2">{a.performedBy.fullName} ({a.performedBy.roleCode})</td>
                    <td className="px-3 py-2 text-slate-600">{a.reason || '—'}</td>
                    <td className="px-3 py-2 text-slate-500">{formatDateTime(a.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal isOpen={Boolean(target)} onClose={() => setTarget(null)} title={op === 'reset' ? 'Confirm Password Reset' : 'Confirm Account Unlock'} subtitle={target ? `${target.fullName} (${target.employeeCode})` : ''} size="md">
        <form onSubmit={execute} className="space-y-4">
          <input required minLength={5} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ticket reference or verification reason *" className="w-full rounded-lg border px-3 py-2 text-sm" />
          {op === 'reset' ? (
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" checked={forceChange} onChange={(e) => setForceChange(e.target.checked)} /> Force password change at next login
            </label>
          ) : null}
          {connector?.simulationAllowed ? (
            <label className="flex items-center gap-2 text-xs text-amber-800">
              <input type="checkbox" checked={allowSim} onChange={(e) => setAllowSim(e.target.checked)} /> Development-only simulation mode
            </label>
          ) : null}
          {result ? (
            <div className={`rounded-lg border p-3 text-xs ${result.status === 'UNAVAILABLE' ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-emerald-200 bg-emerald-50 text-emerald-900'}`}>
              <p className="font-semibold">{result.status} ({result.connectorMode})</p>
              <p className="mt-1">{result.message}</p>
              {result.temporaryPassword ? <p className="mt-2 rounded bg-white p-2 font-mono text-sm font-bold text-slate-900">{result.temporaryPassword}</p> : null}
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTarget(null)} className="rounded-lg border px-4 py-2 text-xs">Close</button>
            <button type="submit" disabled={busy || reason.trim().length < 5} className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white">Confirm</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
