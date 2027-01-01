import { useCallback, useEffect, useState } from 'react';
import { Pencil, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { ErrorState } from '../components/ErrorState';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import {
  assignM365License,
  listM365Assignments,
  listM365Licenses,
  revokeM365License,
  updateM365Catalog,
} from '../services/enterpriseService';
import { listUsers } from '../services/userService';
import { ROLES } from '../utils/constants';
import { extractApiErrorMessage, formatDate } from '../utils/formatters';

export function M365LicensesPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.roleCode === ROLES.ADMIN;

  const [data, setData] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const [editPlan, setEditPlan] = useState(null);
  const [seats, setSeats] = useState(0);
  const [assignPlan, setAssignPlan] = useState(null);
  const [selectedUserId, setSelectedUserId] = useState('');

  const load = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const [catRes, asgRes] = await Promise.all([listM365Licenses(), listM365Assignments({ limit: 100 })]);
      setData(catRes);
      setAssignments(asgRes.assignments);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Could not load Microsoft 365 licenses.'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (isAdmin) listUsers({ limit: 100, isActive: 'true' }).then((r) => setUsers(r.users || [])).catch(() => {});
  }, [isAdmin]);

  if (isLoading) return <LoadingSpinner label="Loading Microsoft 365 catalog..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const graphLive = data?.graphStatus?.liveConfigured;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Microsoft 365 E1 / E3 / E5 Licenses"
        description="Manage Microsoft 365 subscriptions, seat availability, enabled service plans, and employee license assignments."
      />

      {!graphLive ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          <strong>Microsoft Graph Mode: Not Configured (Locally Managed).</strong> Seat counts and assignments below reflect local CloudDesk records — configure Entra ID credentials to synchronize live Microsoft 365 subscriptions.
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-3">
        {(data?.licenses || []).map((plan) => (
          <section key={plan.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-600 text-white">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">{plan.licenseName}</h2>
                  <p className="font-mono text-[11px] text-slate-400">SKU: {plan.skuPartNumber}</p>
                </div>
              </div>
              <StatusBadge variant={plan.sourceMode === 'MICROSOFT_GRAPH' ? 'RESOLVED' : 'OPEN'} label={plan.subscriptionStatus} />
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-center">
              <div><p className="text-lg font-bold text-slate-900 tabular-nums">{plan.totalPurchased}</p><p className="text-[10px] uppercase text-slate-500">Purchased</p></div>
              <div><p className="text-lg font-bold text-brand-700 tabular-nums">{plan.assignedCount}</p><p className="text-[10px] uppercase text-slate-500">Assigned</p></div>
              <div><p className="text-lg font-bold text-emerald-700 tabular-nums">{plan.availableCount}</p><p className="text-[10px] uppercase text-slate-500">Available</p></div>
            </div>

            <div className="mt-3 flex flex-wrap gap-1">
              {(plan.enabledServicePlans || []).map((svc) => (
                <span key={svc} className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-medium text-brand-700">{svc}</span>
              ))}
            </div>

            {isAdmin ? (
              <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
                <button type="button" onClick={() => { setEditPlan(plan); setSeats(plan.totalPurchased); }} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                  <Pencil className="h-3.5 w-3.5" /> Edit Seats
                </button>
                <button type="button" onClick={() => { setAssignPlan(plan); setSelectedUserId(''); }} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700">
                  <UserPlus className="h-3.5 w-3.5" /> Assign
                </button>
              </div>
            ) : null}
          </section>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
        <div className="border-b border-slate-200 px-5 py-3.5"><h2 className="text-sm font-semibold text-slate-900">Employee License Assignments</h2></div>
        <table className="min-w-full divide-y divide-slate-200 text-xs">
          <thead className="bg-slate-50 text-left font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Plan</th>
              <th className="px-4 py-3">Source</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Assigned</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {assignments.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-500">No Microsoft 365 assignments yet.</td></tr>
            ) : assignments.map((a) => (
              <tr key={a.id}>
                <td className="px-4 py-3"><p className="font-semibold text-slate-900">{a.user.fullName}</p><p className="text-[11px] text-slate-500">{a.user.email}</p></td>
                <td className="px-4 py-3 font-medium">{a.licenseName}</td>
                <td className="px-4 py-3 font-mono text-[11px]">{a.sourceMode}</td>
                <td className="px-4 py-3"><StatusBadge variant={a.assignmentStatus === 'ACTIVE' ? 'ASSIGNED' : 'CLOSED'} label={a.assignmentStatus} /></td>
                <td className="px-4 py-3">{formatDate(a.assignedAt)}</td>
                <td className="px-4 py-3 text-right">
                  {isAdmin && a.assignmentStatus === 'ACTIVE' ? (
                    <button type="button" onClick={() => revokeM365License(a.id).then(load).catch((e) => toast.error(extractApiErrorMessage(e)))} className="inline-flex items-center gap-1 rounded px-2 py-1 text-rose-600 hover:bg-rose-50">
                      <Trash2 className="h-3.5 w-3.5" /> Revoke
                    </button>
                  ) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal isOpen={Boolean(editPlan)} onClose={() => setEditPlan(null)} title={`Edit ${editPlan?.licenseName || ''}`} size="sm">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await updateM365Catalog(editPlan.id, { totalPurchased: Number(seats), subscriptionStatus: 'ACTIVE' });
              toast.success('Seats updated.');
              setEditPlan(null);
              await load();
            } catch (err) {
              toast.error(extractApiErrorMessage(err, 'Update failed.'));
            }
          }}
          className="space-y-3"
        >
          <label className="block text-xs font-medium text-slate-700">Total Purchased Seats</label>
          <input type="number" min={0} required value={seats} onChange={(e) => setSeats(e.target.value)} className="w-full rounded-lg border px-3 py-2 text-sm" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditPlan(null)} className="rounded-lg border px-4 py-2 text-xs">Cancel</button>
            <button type="submit" className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white">Save</button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={Boolean(assignPlan)} onClose={() => setAssignPlan(null)} title={`Assign ${assignPlan?.licenseName || ''}`} size="sm">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const res = await assignM365License(assignPlan.id, { userId: Number(selectedUserId) });
              toast.info(res.message);
              setAssignPlan(null);
              await load();
            } catch (err) {
              toast.error(extractApiErrorMessage(err, 'Assignment failed.'));
            }
          }}
          className="space-y-3"
        >
          <select required value={selectedUserId} onChange={(e) => setSelectedUserId(e.target.value)} className="w-full rounded-lg border px-3 py-2 text-sm">
            <option value="">Select employee...</option>
            {users.map((u) => <option key={u.id} value={u.id}>{u.fullName} ({u.employeeCode})</option>)}
          </select>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAssignPlan(null)} className="rounded-lg border px-4 py-2 text-xs">Cancel</button>
            <button type="submit" className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white">Assign Plan</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
