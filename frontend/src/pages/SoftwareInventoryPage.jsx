import { useCallback, useEffect, useState } from 'react';
import { Package, Plus, Trash2 } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { listAssets } from '../services/assetService';
import {
  assignSoftware,
  createSoftware,
  listSoftware,
  listSoftwareAssignments,
  revokeSoftware,
} from '../services/enterpriseService';
import { listUsers } from '../services/userService';
import { ROLES, SOFTWARE_CATEGORY_LABELS, SOFTWARE_LICENSE_TYPE_LABELS } from '../utils/constants';
import { extractApiErrorMessage, formatDate } from '../utils/formatters';

export function SoftwareInventoryPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.roleCode === ROLES.ADMIN;

  const [tab, setTab] = useState('catalog');
  const [products, setProducts] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [users, setUsers] = useState([]);
  const [assets, setAssets] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ softwareName: '', publisher: '', version: '', edition: '', category: 'OFFICE_SUITE', licenseType: 'SUBSCRIPTION', licenseKey: '', totalLicenses: 10, vendor: '', expiryDate: '' });

  const [assignTarget, setAssignTarget] = useState(null);
  const [assignForm, setAssignForm] = useState({ userId: '', assetId: '', notes: '' });

  const load = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const [pRes, aRes] = await Promise.all([listSoftware({ limit: 50 }), listSoftwareAssignments({ limit: 50 })]);
      setProducts(pRes.products);
      setAssignments(aRes.assignments);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Unable to load software inventory.'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (isAdmin) {
      listUsers({ limit: 100, isActive: 'true' }).then((r) => setUsers(r.users || [])).catch(() => {});
      listAssets({ limit: 100 }).then((r) => setAssets(r.assets || [])).catch(() => {});
    }
  }, [isAdmin]);

  async function handleCreate(e) {
    e.preventDefault();
    try {
      await createSoftware({ ...form, totalLicenses: Number(form.totalLicenses), expiryDate: form.expiryDate || null });
      toast.success('Software added to catalog.');
      setAddOpen(false);
      await load();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Could not add software.'));
    }
  }

  async function handleAssign(e) {
    e.preventDefault();
    try {
      await assignSoftware(assignTarget.id, {
        userId: assignForm.userId ? Number(assignForm.userId) : null,
        assetId: assignForm.assetId ? Number(assignForm.assetId) : null,
        notes: assignForm.notes || null,
      });
      toast.success('Software license assigned.');
      setAssignTarget(null);
      await load();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Assignment failed.'));
    }
  }

  async function handleRevoke(id) {
    try {
      await revokeSoftware(id, 'Revoked via Software Inventory');
      toast.info('Software assignment revoked.');
      await load();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Could not revoke assignment.'));
    }
  }

  return (
    <div>
      <PageHeader
        title="Software Inventory & Licenses"
        description="Track purchased software, masked license key references, seat availability, and employee/device assignments."
        actions={
          isAdmin ? (
            <button type="button" onClick={() => setAddOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700">
              <Plus className="h-4 w-4" /> Register Software
            </button>
          ) : null
        }
      />

      <div className="mb-4 flex gap-2 border-b border-slate-200 pb-px">
        {['catalog', 'assignments'].map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} className={`border-b-2 px-4 py-2 text-xs font-semibold capitalize ${tab === t ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500'}`}>
            {t} ({t === 'catalog' ? products.length : assignments.length})
          </button>
        ))}
      </div>

      {isLoading ? <LoadingSpinner label="Loading software..." /> : error ? <ErrorState message={error} onRetry={load} /> : tab === 'catalog' ? (
        products.length === 0 ? (
          <EmptyState icon={Package} title="No software registered" description="Register Microsoft Office, Adobe, AutoCAD, AV, or VPN products." />
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-left font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Software</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Masked Key Ref</th>
                    <th className="px-4 py-3">Seats (Used / Total)</th>
                    <th className="px-4 py-3">Expiry</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {products.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{p.softwareName}</p>
                        <p className="text-slate-500">{p.publisher} · {SOFTWARE_CATEGORY_LABELS[p.category] || p.category}</p>
                      </td>
                      <td className="px-4 py-3">{SOFTWARE_LICENSE_TYPE_LABELS[p.licenseType] || p.licenseType}</td>
                      <td className="px-4 py-3 font-mono text-[11px]">{p.licenseKeyMasked || '—'}</td>
                      <td className="px-4 py-3 font-mono font-semibold">{p.assignedLicenses} / {p.totalLicenses} <span className="font-normal text-emerald-700">({p.availableLicenses} free)</span></td>
                      <td className="px-4 py-3">{formatDate(p.expiryDate)}</td>
                      <td className="px-4 py-3 text-right">
                        {isAdmin ? (
                          <button type="button" disabled={p.licenseType !== 'OPEN_SOURCE' && p.availableLicenses <= 0} onClick={() => { setAssignTarget(p); setAssignForm({ userId: '', assetId: '', notes: '' }); }} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40">
                            Assign
                          </button>
                        ) : <span className="text-slate-400">Read-only</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-left font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Software</th>
                <th className="px-4 py-3">Assigned To</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Assigned Date</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {assignments.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-3 font-semibold text-slate-900">{a.softwareName}</td>
                  <td className="px-4 py-3">{a.user ? `${a.user.fullName} (${a.user.employeeCode})` : ''}{a.user && a.asset ? ' · ' : ''}{a.asset ? `${a.asset.assetTag}` : ''}</td>
                  <td className="px-4 py-3"><StatusBadge variant={a.status === 'ACTIVE' ? 'RESOLVED' : 'CLOSED'} label={a.status} /></td>
                  <td className="px-4 py-3">{formatDate(a.assignedAt)}</td>
                  <td className="px-4 py-3 text-right">
                    {isAdmin && a.status === 'ACTIVE' ? (
                      <button type="button" onClick={() => handleRevoke(a.id)} className="inline-flex items-center gap-1 rounded px-2 py-1 text-rose-600 hover:bg-rose-50">
                        <Trash2 className="h-3.5 w-3.5" /> Revoke
                      </button>
                    ) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal isOpen={addOpen} onClose={() => setAddOpen(false)} title="Register Software Product" size="md">
        <form onSubmit={handleCreate} className="space-y-3">
          <input required placeholder="Software Name *" value={form.softwareName} onChange={(e) => setForm({ ...form, softwareName: e.target.value })} className="w-full rounded-lg border px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <input required placeholder="Publisher *" value={form.publisher} onChange={(e) => setForm({ ...form, publisher: e.target.value })} className="rounded-lg border px-3 py-2 text-sm" />
            <input type="number" min={0} required placeholder="Total Seats" value={form.totalLicenses} onChange={(e) => setForm({ ...form, totalLicenses: e.target.value })} className="rounded-lg border px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="rounded-lg border px-3 py-2 text-sm">
              {Object.entries(SOFTWARE_CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select value={form.licenseType} onChange={(e) => setForm({ ...form, licenseType: e.target.value })} className="rounded-lg border px-3 py-2 text-sm">
              {Object.entries(SOFTWARE_LICENSE_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <input placeholder="License Key (auto-masked on save)" value={form.licenseKey} onChange={(e) => setForm({ ...form, licenseKey: e.target.value })} className="w-full rounded-lg border px-3 py-2 text-sm" />
          <input type="date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} className="w-full rounded-lg border px-3 py-2 text-sm" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAddOpen(false)} className="rounded-lg border px-4 py-2 text-xs">Cancel</button>
            <button type="submit" className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white">Save Software</button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={Boolean(assignTarget)} onClose={() => setAssignTarget(null)} title={`Assign ${assignTarget?.softwareName || ''}`} size="sm">
        <form onSubmit={handleAssign} className="space-y-3">
          <select value={assignForm.userId} onChange={(e) => setAssignForm({ ...assignForm, userId: e.target.value })} className="w-full rounded-lg border px-3 py-2 text-sm">
            <option value="">Employee (optional)...</option>
            {users.map((u) => <option key={u.id} value={u.id}>{u.fullName} ({u.employeeCode})</option>)}
          </select>
          <select value={assignForm.assetId} onChange={(e) => setAssignForm({ ...assignForm, assetId: e.target.value })} className="w-full rounded-lg border px-3 py-2 text-sm">
            <option value="">Device (optional)...</option>
            {assets.map((a) => <option key={a.id} value={a.id}>{a.assetTag} — {a.assetName}</option>)}
          </select>
          <input placeholder="Notes" value={assignForm.notes} onChange={(e) => setAssignForm({ ...assignForm, notes: e.target.value })} className="w-full rounded-lg border px-3 py-2 text-sm" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAssignTarget(null)} className="rounded-lg border px-4 py-2 text-xs">Cancel</button>
            <button type="submit" disabled={!assignForm.userId && !assignForm.assetId} className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white">Assign License</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
