import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  HardDrive,
  KeyRound,
  Lock,
  Package,
  Pencil,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { ErrorState } from '../components/ErrorState';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import {
  getEmployeeProfile,
  resetEmployeePassword,
  unlockEmployeeAccount,
  updateEmployeeDirectoryProfile,
} from '../services/enterpriseService';
import { listUsers } from '../services/userService';
import { ASSET_CATEGORY_LABELS, ROLES } from '../utils/constants';
import { extractApiErrorMessage, formatDate, formatDateTime } from '../utils/formatters';

function Detail({ label, value, mono = false }) {
  return (
    <div>
      <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className={`mt-0.5 text-sm text-slate-900 ${mono ? 'font-mono text-xs' : ''}`}>
        {value !== null && value !== undefined && value !== '' ? value : <span className="italic text-slate-400">—</span>}
      </dd>
    </div>
  );
}

export function EmployeeProfilePage() {
  const { userId } = useParams();
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.roleCode === ROLES.ADMIN;
  const isStaff = isAdmin || user?.roleCode === ROLES.TECHNICIAN;

  const [data, setData] = useState(null);
  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  // Edit directory modal
  const [editOpen, setEditOpen] = useState(false);
  const [dirForm, setDirForm] = useState({});
  const [saving, setSaving] = useState(false);

  // Reset / Unlock modal
  const [opModal, setOpModal] = useState(null); // 'reset' | 'unlock'
  const [reason, setReason] = useState('');
  const [forceChange, setForceChange] = useState(true);
  const [allowSim, setAllowSim] = useState(false);
  const [opResult, setOpResult] = useState(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const res = await getEmployeeProfile(userId);
      setData(res);
      setDirForm({
        designation: res.employee.designation || '',
        managerId: res.employee.manager?.id || '',
        officeLocation: res.employee.officeLocation || '',
        employmentStatus: res.employee.employmentStatus || 'ACTIVE',
        joiningDate: res.employee.joiningDate || '',
        adUsername: res.employee.directory.adUsername || '',
        upn: res.employee.directory.upn || '',
        domainName: res.employee.directory.domainName || '',
        organizationalUnit: res.employee.directory.organizationalUnit || '',
        adAccountStatus: res.employee.directory.accountStatus || 'MANAGED_LOCAL',
        adAccountEnabled: res.employee.directory.accountEnabled ?? true,
        adAccountLocked: res.employee.directory.accountLocked ?? false,
        sourceMode: res.employee.directory.sourceMode || 'LOCAL_MANAGED',
      });
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Unable to load employee IT profile.'));
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (isAdmin) {
      listUsers({ limit: 100 }).then((r) => setUsers(r.users || [])).catch(() => {});
    }
  }, [isAdmin]);

  async function handleSaveDir(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await updateEmployeeDirectoryProfile(userId, {
        ...dirForm,
        managerId: dirForm.managerId ? Number(dirForm.managerId) : null,
        joiningDate: dirForm.joiningDate || null,
      });
      toast.success('Directory profile updated.');
      setEditOpen(false);
      await load();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Could not update directory profile.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleOpSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setOpResult(null);
    try {
      const res =
        opModal === 'reset'
          ? await resetEmployeePassword(userId, {
              reason: reason.trim(),
              forceChangeNextLogin: forceChange,
              allowSimulation: allowSim,
            })
          : await unlockEmployeeAccount(userId, {
              reason: reason.trim(),
              allowSimulation: allowSim,
            });
      setOpResult(res);
      await load();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Directory operation failed.'));
    } finally {
      setSaving(false);
    }
  }

  if (isLoading) return <LoadingSpinner label="Loading employee IT profile..." />;
  if (error || !data) {
    return (
      <div>
        <Link to="/directory" className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Directory
        </Link>
        <ErrorState title="Could not open employee profile" message={error || 'Not found.'} onRetry={load} />
      </div>
    );
  }

  const { employee, assignedResources, passwordResetHistory, connectorStatus } = data;
  const activeAssets = (assignedResources.assets || []).filter((a) => !a.returnedAt);

  return (
    <div className="space-y-6">
      {isStaff ? (
        <Link to="/directory" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Employee Directory
        </Link>
      ) : null}

      {/* Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800">{employee.employeeCode}</span>
              <StatusBadge variant={employee.roleCode} label={employee.roleName} />
              <StatusBadge variant={employee.directory.accountEnabled ? 'RESOLVED' : 'CLOSED'} label={employee.directory.accountEnabled ? 'AD Enabled' : 'AD Disabled'} />
              {employee.directory.accountLocked ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700"><Lock className="h-3 w-3" /> Locked</span>
              ) : null}
              <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">{employee.directory.sourceMode}</span>
            </div>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{employee.fullName}</h1>
            <p className="text-sm text-slate-500">{employee.email}{employee.department ? ` · ${employee.department}` : ''}{employee.designation ? ` · ${employee.designation}` : ''}</p>
          </div>

          {isStaff ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => { setOpResult(null); setReason(''); setOpModal('reset'); }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700"
              >
                <KeyRound className="h-3.5 w-3.5" /> Reset AD Password
              </button>
              <button
                type="button"
                onClick={() => { setOpResult(null); setReason(''); setOpModal('unlock'); }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Unlock className="h-3.5 w-3.5" /> Unlock Account
              </button>
              {isAdmin ? (
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit AD Profile
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {/* Employee & Directory Information */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">Employee Information</h2>
          <dl className="grid gap-4 sm:grid-cols-2">
            <Detail label="Full Name" value={employee.fullName} />
            <Detail label="Employee ID" value={employee.employeeCode} mono />
            <Detail label="Corporate Email" value={employee.email} />
            <Detail label="Department" value={employee.department} />
            <Detail label="Designation" value={employee.designation} />
            <Detail label="Reporting Manager" value={employee.manager?.fullName} />
            <Detail label="Office Location" value={employee.officeLocation} />
            <Detail label="Employment Status" value={employee.employmentStatus} />
            <Detail label="Joining Date" value={formatDate(employee.joiningDate)} />
          </dl>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">Active Directory / Entra ID Information</h2>
          <dl className="grid gap-4 sm:grid-cols-2">
            <Detail label="AD Username" value={employee.directory.adUsername} mono />
            <Detail label="UPN" value={employee.directory.upn} mono />
            <Detail label="Domain" value={employee.directory.domainName} />
            <Detail label="Organizational Unit" value={employee.directory.organizationalUnit} mono />
            <Detail label="Account Status" value={employee.directory.accountStatus} />
            <Detail label="Source Mode" value={employee.directory.sourceMode} />
            <Detail label="Password Last Changed" value={formatDateTime(employee.directory.passwordLastChanged)} />
            <Detail label="Password Expiry" value={formatDateTime(employee.directory.passwordExpiry)} />
            <Detail label="Last Directory Sync" value={formatDateTime(employee.directory.lastSyncAt)} />
          </dl>
        </section>
      </div>

      {/* Assigned IT Resources */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
          <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <HardDrive className="h-4 w-4 text-brand-600" /> Assigned Devices ({activeAssets.length})
          </h2>
          {activeAssets.length === 0 ? (
            <p className="text-xs text-slate-500">No devices currently assigned.</p>
          ) : (
            <ul className="space-y-2.5 text-xs">
              {activeAssets.map((item) => (
                <li key={item.assignmentId} className="rounded-lg border border-slate-200 p-3">
                  <Link to={`/assets/${item.asset.id}`} className="font-semibold text-brand-700 hover:underline">
                    {item.asset.assetTag} — {item.asset.assetName}
                  </Link>
                  <p className="text-slate-500">
                    {ASSET_CATEGORY_LABELS[item.asset.category] || item.asset.category} · {item.asset.brand} {item.asset.model}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
          <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <Package className="h-4 w-4 text-brand-600" /> Software Licenses ({assignedResources.software.length})
          </h2>
          {assignedResources.software.length === 0 ? (
            <p className="text-xs text-slate-500">No software assigned.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {assignedResources.software.map((s) => (
                <li key={s.id} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                  <div>
                    <p className="font-semibold text-slate-900">{s.softwareName}</p>
                    <p className="text-slate-500">{s.publisher}</p>
                  </div>
                  <StatusBadge variant={s.status === 'ACTIVE' ? 'RESOLVED' : 'CLOSED'} label={s.status} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
          <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <ShieldCheck className="h-4 w-4 text-brand-600" /> Microsoft 365 Plans ({assignedResources.m365Licenses.length})
          </h2>
          {assignedResources.m365Licenses.length === 0 ? (
            <p className="text-xs text-slate-500">No Microsoft 365 plan assigned.</p>
          ) : (
            <div className="space-y-3 text-xs">
              {assignedResources.m365Licenses.map((m) => (
                <div key={m.id} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{m.licenseName}</span>
                    <StatusBadge variant={m.assignmentStatus === 'ACTIVE' ? 'ASSIGNED' : 'CLOSED'} label={m.assignmentStatus} />
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400">Source: {m.sourceMode}</p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {(m.enabledServices || []).map((svc) => (
                      <span key={svc} className="rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-medium text-brand-700">{svc}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Password Reset History (Admin/Tech only) */}
      {isStaff ? (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Password Reset &amp; Account Operation History</h2>
          {passwordResetHistory.length === 0 ? (
            <p className="text-xs text-slate-500">No operations recorded for this employee yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-left font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Operation</th>
                    <th className="px-3 py-2">Mode</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Performed By</th>
                    <th className="px-3 py-2">Reason</th>
                    <th className="px-3 py-2">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {passwordResetHistory.map((h) => (
                    <tr key={h.id}>
                      <td className="px-3 py-2 font-medium">{h.operationType}</td>
                      <td className="px-3 py-2 font-mono text-[11px]">{h.connectorMode}</td>
                      <td className="px-3 py-2"><StatusBadge variant={h.executionStatus === 'SUCCESS' ? 'RESOLVED' : 'OPEN'} label={h.executionStatus} /></td>
                      <td className="px-3 py-2">{h.performedBy.fullName}</td>
                      <td className="px-3 py-2 text-slate-600">{h.reason || '—'}</td>
                      <td className="px-3 py-2 text-slate-500">{formatDateTime(h.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {/* Edit AD Profile Modal */}
      <Modal isOpen={editOpen} onClose={() => setEditOpen(false)} title="Edit Employee Directory Profile" size="lg">
        <form onSubmit={handleSaveDir} className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Designation</label>
            <input value={dirForm.designation || ''} onChange={(e) => setDirForm({ ...dirForm, designation: e.target.value })} className="w-full rounded-lg border px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Reporting Manager</label>
            <select value={dirForm.managerId || ''} onChange={(e) => setDirForm({ ...dirForm, managerId: e.target.value })} className="w-full rounded-lg border px-3 py-2 text-sm">
              <option value="">None</option>
              {users.filter((u) => u.id !== employee.id).map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">AD Username</label>
            <input value={dirForm.adUsername || ''} onChange={(e) => setDirForm({ ...dirForm, adUsername: e.target.value })} className="w-full rounded-lg border px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">UPN</label>
            <input value={dirForm.upn || ''} onChange={(e) => setDirForm({ ...dirForm, upn: e.target.value })} className="w-full rounded-lg border px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Domain</label>
            <input value={dirForm.domainName || ''} onChange={(e) => setDirForm({ ...dirForm, domainName: e.target.value })} className="w-full rounded-lg border px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Organizational Unit (OU)</label>
            <input value={dirForm.organizationalUnit || ''} onChange={(e) => setDirForm({ ...dirForm, organizationalUnit: e.target.value })} className="w-full rounded-lg border px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">AD Account Status</label>
            <select value={dirForm.adAccountStatus || 'MANAGED_LOCAL'} onChange={(e) => setDirForm({ ...dirForm, adAccountStatus: e.target.value })} className="w-full rounded-lg border px-3 py-2 text-sm">
              {['MANAGED_LOCAL', 'ACTIVE', 'DISABLED', 'LOCKED', 'EXPIRED'].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Joining Date</label>
            <input type="date" value={dirForm.joiningDate || ''} onChange={(e) => setDirForm({ ...dirForm, joiningDate: e.target.value })} className="w-full rounded-lg border px-3 py-2 text-sm" />
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input type="checkbox" checked={Boolean(dirForm.adAccountEnabled)} onChange={(e) => setDirForm({ ...dirForm, adAccountEnabled: e.target.checked })} /> AD Account Enabled
          </label>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input type="checkbox" checked={Boolean(dirForm.adAccountLocked)} onChange={(e) => setDirForm({ ...dirForm, adAccountLocked: e.target.checked })} /> AD Account Locked
          </label>
          <div className="col-span-full flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setEditOpen(false)} className="rounded-lg border px-4 py-2 text-xs font-medium">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white">Save Profile</button>
          </div>
        </form>
      </Modal>

      {/* Password Reset / Unlock Confirmation Modal */}
      <Modal
        isOpen={Boolean(opModal)}
        onClose={() => { setOpModal(null); setOpResult(null); }}
        title={opModal === 'reset' ? 'Confirm AD Password Reset' : 'Confirm AD Account Unlock'}
        subtitle={`${employee.fullName} (${employee.employeeCode}) — ${employee.directory.upn}`}
        size="md"
      >
        <form onSubmit={handleOpSubmit} className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            Connector mode: <strong>{connectorStatus?.activeDirectory?.mode || 'UNAVAILABLE'}</strong>. No plaintext passwords are stored in MySQL or logs.
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Ticket Reference / Verification Reason *</label>
            <input required minLength={5} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g., TKT-2027-0010 caller verified by manager" className="w-full rounded-lg border px-3 py-2 text-sm" />
          </div>
          {opModal === 'reset' ? (
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" checked={forceChange} onChange={(e) => setForceChange(e.target.checked)} />
              Force password change at next login
            </label>
          ) : null}
          {connectorStatus?.activeDirectory?.simulationAllowed ? (
            <label className="flex items-center gap-2 text-xs text-amber-800">
              <input type="checkbox" checked={allowSim} onChange={(e) => setAllowSim(e.target.checked)} />
              Development-only simulation mode (does not modify real Active Directory)
            </label>
          ) : null}

          {opResult ? (
            <div className={`rounded-lg border p-3 text-xs ${opResult.status === 'UNAVAILABLE' ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-emerald-200 bg-emerald-50 text-emerald-900'}`}>
              <p className="font-semibold">Result: {opResult.status} ({opResult.connectorMode})</p>
              <p className="mt-1">{opResult.message}</p>
              {opResult.temporaryPassword ? (
                <div className="mt-2 rounded bg-white p-2">
                  <p className="text-[11px] font-medium text-slate-500">One-Time Temporary Password (shown once — copy securely):</p>
                  <p className="font-mono text-sm font-bold text-slate-900">{opResult.temporaryPassword}</p>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { setOpModal(null); setOpResult(null); }} className="rounded-lg border px-4 py-2 text-xs font-medium">Close</button>
            <button type="submit" disabled={saving || reason.trim().length < 5} className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white">
              {saving ? 'Executing...' : opModal === 'reset' ? 'Execute Reset' : 'Unlock Account'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
