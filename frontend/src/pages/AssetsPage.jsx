import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Eye,
  Pencil,
  Plus,
  Search,
  UserPlus,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { DataTable } from '../components/DataTable';
import { ErrorState } from '../components/ErrorState';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../hooks/useAuth';
import { useDebounce } from '../hooks/useDebounce';
import { useToast } from '../hooks/useToast';
import {
  assignAsset,
  createAsset,
  listAssets,
  returnAsset,
  updateAsset,
} from '../services/assetService';
import { getAssetSummary } from '../services/enterpriseService';
import { listUsers } from '../services/userService';
import {
  ASSET_CATEGORY_LABELS,
  ASSET_CATEGORY_OPTIONS,
  ASSET_STATUS_LABELS,
  ASSET_STATUS_OPTIONS,
  ASSET_STATUSES,
  ROLES,
} from '../utils/constants';
import {
  extractApiErrorMessage,
  extractValidationErrors,
  formatDate,
  formatDateTime,
} from '../utils/formatters';

const EMPTY_CREATE_FORM = {
  assetName: '',
  hostname: '',
  category: 'LAPTOP',
  brand: '',
  manufacturer: '',
  model: '',
  serialNumber: '',
  purchaseDate: '',
  purchaseCost: '',
  warrantyExpiry: '',
  vendor: '',
  location: '',
  department: '',
  notes: '',
};

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500';

export function AssetsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.roleCode === ROLES.ADMIN;

  const [assets, setAssets] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 15, totalItems: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [warrantyFilter, setWarrantyFilter] = useState('');
  const debouncedSearch = useDebounce(searchInput, 300);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [employees, setEmployees] = useState([]);
  const [summary, setSummary] = useState(null);

  // Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(EMPTY_CREATE_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);

  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({});

  const [assignTarget, setAssignTarget] = useState(null);
  const [assignForm, setAssignForm] = useState({ userId: '', conditionOut: '', notes: '' });

  const [returnTarget, setReturnTarget] = useState(null);
  const [returnForm, setReturnForm] = useState({ conditionIn: '', nextStatus: 'AVAILABLE', notes: '' });

  const [detailAsset, setDetailAsset] = useState(null);
  const [detailHistory] = useState([]);

  const loadAssets = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const result = await listAssets({
        page,
        limit: 15,
        category: categoryFilter || undefined,
        status: statusFilter || undefined,
        warrantyExpiringDays: warrantyFilter || undefined,
        search: debouncedSearch || undefined,
      });
      setAssets(result.assets);
      setMeta(result.meta);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Unable to load IT assets.'));
    } finally {
      setIsLoading(false);
    }
  }, [page, categoryFilter, statusFilter, warrantyFilter, debouncedSearch]);

  useEffect(() => {
    loadAssets();
  }, [loadAssets]);

  useEffect(() => {
    getAssetSummary().then(setSummary).catch(() => {});
  }, [assets.length]);

  useEffect(() => {
    if (!isAdmin) return;
    listUsers({ isActive: 'true', limit: 100 })
      .then((res) => setEmployees(res.users))
      .catch(() => {});
  }, [isAdmin]);

  function openEdit(asset) {
    setEditTarget(asset);
    setFormErrors({});
    setEditForm({
      assetName: asset.assetName,
      hostname: asset.hostname || '',
      category: asset.category,
      brand: asset.brand,
      manufacturer: asset.manufacturer || '',
      model: asset.model,
      serialNumber: asset.serialNumber,
      status: asset.status,
      purchaseDate: asset.purchaseDate || '',
      purchaseCost: asset.purchaseCost ?? '',
      warrantyExpiry: asset.warrantyExpiry || '',
      vendor: asset.vendor || '',
      location: asset.location || '',
      department: asset.department || '',
      notes: asset.notes || '',
    });
  }

  async function handleCreateSubmit(e) {
    e.preventDefault();
    setIsSaving(true);
    setFormErrors({});
    try {
      const created = await createAsset(createForm);
      toast.success(`Registered ${created.assetTag}.`);
      setCreateOpen(false);
      setCreateForm(EMPTY_CREATE_FORM);
      setPage(1);
      loadAssets();
    } catch (err) {
      setFormErrors(extractValidationErrors(err));
      toast.error(extractApiErrorMessage(err, 'Could not create asset.'));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleEditSubmit(e) {
    e.preventDefault();
    if (!editTarget) return;
    setIsSaving(true);
    setFormErrors({});
    try {
      const updated = await updateAsset(editTarget.id, editForm);
      toast.success(`Updated ${updated.assetTag}.`);
      setEditTarget(null);
      loadAssets();
    } catch (err) {
      setFormErrors(extractValidationErrors(err));
      toast.error(extractApiErrorMessage(err, 'Could not update asset.'));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleAssignSubmit(e) {
    e.preventDefault();
    if (!assignTarget || !assignForm.userId) return;
    setIsSaving(true);
    try {
      const updated = await assignAsset(assignTarget.id, {
        userId: Number(assignForm.userId),
        conditionOut: assignForm.conditionOut || null,
        notes: assignForm.notes || null,
      });
      toast.success(`Assigned ${updated.assetTag} to ${updated.currentAssignee?.fullName}.`);
      setAssignTarget(null);
      setAssignForm({ userId: '', conditionOut: '', notes: '' });
      loadAssets();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Could not assign asset.'));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleReturnSubmit(e) {
    e.preventDefault();
    if (!returnTarget) return;
    setIsSaving(true);
    try {
      const updated = await returnAsset(returnTarget.id, {
        conditionIn: returnForm.conditionIn || null,
        nextStatus: returnForm.nextStatus,
        notes: returnForm.notes || null,
      });
      toast.success(`Returned ${updated.assetTag} (${ASSET_STATUS_LABELS[updated.status]}).`);
      setReturnTarget(null);
      setReturnForm({ conditionIn: '', nextStatus: 'AVAILABLE', notes: '' });
      loadAssets();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Could not return asset.'));
    } finally {
      setIsSaving(false);
    }
  }

  const columns = [
    {
      key: 'assetTag',
      label: 'Asset ID',
      render: (row) => (
        <Link
          to={`/assets/${row.id}`}
          className="font-mono text-xs font-semibold text-brand-700 hover:underline"
        >
          {row.assetTag}
        </Link>
      ),
    },
    {
      key: 'assetName',
      label: 'Hardware',
      render: (row) => (
        <div>
          <Link to={`/assets/${row.id}`} className="font-medium text-slate-900 hover:text-brand-700 hover:underline">
            {row.assetName}
          </Link>
          <p className="text-xs text-slate-500">
            {row.brand} {row.model} · <span className="font-mono">{row.serialNumber}</span>
            {row.hostname ? <> · <span className="font-mono text-brand-700">{row.hostname}</span></> : null}
          </p>
        </div>
      ),
    },
    {
      key: 'category',
      label: 'Category',
      render: (row) => <span className="text-xs text-slate-700">{ASSET_CATEGORY_LABELS[row.category] || row.category}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <StatusBadge variant={row.status} label={ASSET_STATUS_LABELS[row.status] || row.status} dot />
      ),
    },
    {
      key: 'assignee',
      label: 'Assigned To',
      render: (row) =>
        row.currentAssignee ? (
          <div className="text-xs">
            <p className="font-medium text-slate-800">{row.currentAssignee.fullName}</p>
            <p className="text-slate-500">{row.currentAssignee.employeeCode}</p>
          </div>
        ) : (
          <span className="text-xs italic text-slate-400">Unassigned</span>
        ),
    },
    {
      key: 'warrantyExpiry',
      label: 'Warranty',
      render: (row) => <span className="text-xs text-slate-500">{formatDate(row.warrantyExpiry)}</span>,
    },
    {
      key: 'actions',
      label: 'Actions',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (row) => (
        <div className="inline-flex items-center justify-end gap-1">
          <Link
            to={`/assets/${row.id}`}
            title="Open full endpoint profile"
            className="rounded-lg p-1.5 text-brand-600 hover:bg-brand-50"
          >
            <Eye className="h-4 w-4" />
          </Link>
          {isAdmin ? (
            <>
              <button
                type="button"
                onClick={() => openEdit(row)}
                title="Edit asset"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-brand-50 hover:text-brand-700"
              >
                <Pencil className="h-4 w-4" />
              </button>
              {row.status === ASSET_STATUSES.AVAILABLE ? (
                <button
                  type="button"
                  onClick={() => {
                    setAssignTarget(row);
                    setAssignForm({ userId: '', conditionOut: 'Good condition', notes: '' });
                  }}
                  title="Assign to employee"
                  className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2 py-1 text-xs font-medium text-brand-700 hover:bg-brand-100"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Assign
                </button>
              ) : null}
              {row.currentAssignee ? (
                <button
                  type="button"
                  onClick={() => {
                    setReturnTarget(row);
                    setReturnForm({ conditionIn: 'Good condition', nextStatus: 'AVAILABLE', notes: '' });
                  }}
                  title="Return asset"
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  Return
                </button>
              ) : null}
            </>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title={isAdmin ? 'IT Asset Inventory' : 'Assets Directory (Read-Only)'}
        description={
          isAdmin
            ? 'Track laptops, monitors, printers, networking gear, warranty expiry, and assignment history.'
            : 'Read-only hardware inventory lookup for troubleshooting tickets and incidents.'
        }
        badge={
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-medium text-slate-600 tabular-nums">
            {meta.totalItems} assets
          </span>
        }
        actions={
          isAdmin ? (
            <button
              type="button"
              onClick={() => {
                setFormErrors({});
                setCreateForm(EMPTY_CREATE_FORM);
                setCreateOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-700"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Asset
            </button>
          ) : null
        }
      />

      {summary?.totals ? (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {[
            { label: 'Total Devices', value: summary.totals.totalDevices, cls: 'text-slate-900' },
            { label: 'Assigned', value: summary.totals.assignedDevices, cls: 'text-brand-700' },
            { label: 'Available', value: summary.totals.availableDevices, cls: 'text-emerald-700' },
            { label: 'Maintenance', value: summary.totals.maintenanceDevices, cls: 'text-amber-700' },
            { label: 'Retired', value: summary.totals.retiredDevices, cls: 'text-slate-500' },
            { label: 'Warranty (30d)', value: summary.totals.warrantyExpiring30, cls: 'text-orange-700' },
            { label: 'Unassigned', value: summary.totals.unassignedDevices, cls: 'text-slate-700' },
          ].map((k) => (
            <div key={k.label} className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-card">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{k.label}</p>
              <p className={`mt-0.5 text-xl font-bold tabular-nums ${k.cls}`}>{k.value}</p>
            </div>
          ))}
        </div>
      ) : null}

      <div className="mb-4 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setPage(1);
            }}
            placeholder="Search tag, model, serial, or holder..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by category"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">All categories</option>
          {ASSET_CATEGORY_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by status"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">All statuses</option>
          {ASSET_STATUS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <select
          value={warrantyFilter}
          onChange={(e) => {
            setWarrantyFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by warranty expiry"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">Any warranty</option>
          <option value="30">Expiring in 30 days</option>
          <option value="90">Expiring in 90 days</option>
        </select>
      </div>

      {error ? (
        <ErrorState title="Could not load IT assets" message={error} onRetry={loadAssets} />
      ) : (
        <DataTable
          columns={columns}
          rows={assets}
          isLoading={isLoading}
          meta={meta}
          onPageChange={setPage}
          emptyTitle="No IT assets found"
          emptyDescription={
            isAdmin
              ? 'Register organizational laptops, monitors, printers, or networking gear.'
              : 'No assets match your search filters.'
          }
        />
      )}

      {/* Create Asset Modal */}
      <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title="Register New IT Asset" size="lg">
        <AssetForm
          form={createForm}
          setForm={setCreateForm}
          errors={formErrors}
          isSaving={isSaving}
          onCancel={() => setCreateOpen(false)}
          onSubmit={handleCreateSubmit}
          submitLabel="Register Asset"
        />
      </Modal>

      {/* Edit Asset Modal */}
      <Modal
        isOpen={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Edit ${editTarget?.assetTag || ''}`}
        size="lg"
      >
        <AssetForm
          form={editForm}
          setForm={setEditForm}
          errors={formErrors}
          isSaving={isSaving}
          showStatus
          onCancel={() => setEditTarget(null)}
          onSubmit={handleEditSubmit}
          submitLabel="Save Changes"
        />
      </Modal>

      {/* Assign Asset Modal */}
      <Modal
        isOpen={Boolean(assignTarget)}
        onClose={() => setAssignTarget(null)}
        title={`Assign ${assignTarget?.assetTag || ''}`}
        subtitle={assignTarget ? `${assignTarget.assetName} (${assignTarget.brand} ${assignTarget.model})` : ''}
        size="sm"
      >
        <form onSubmit={handleAssignSubmit} className="space-y-4">
          <Field label="Employee" required>
            <select
              required
              value={assignForm.userId}
              onChange={(e) => setAssignForm((f) => ({ ...f, userId: e.target.value }))}
              className={inputClass}
            >
              <option value="">Select employee...</option>
              {employees.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} ({u.employeeCode} · {u.roleCode})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Condition at handover">
            <input
              value={assignForm.conditionOut}
              onChange={(e) => setAssignForm((f) => ({ ...f, conditionOut: e.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label="Notes">
            <textarea
              rows={2}
              value={assignForm.notes}
              onChange={(e) => setAssignForm((f) => ({ ...f, notes: e.target.value }))}
              className={inputClass}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAssignTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700">
              Cancel
            </button>
            <button type="submit" disabled={isSaving} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">
              {isSaving ? 'Assigning...' : 'Assign Asset'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Return Asset Modal */}
      <Modal
        isOpen={Boolean(returnTarget)}
        onClose={() => setReturnTarget(null)}
        title={`Return ${returnTarget?.assetTag || ''}`}
        subtitle={returnTarget?.currentAssignee ? `Currently held by ${returnTarget.currentAssignee.fullName}` : ''}
        size="sm"
      >
        <form onSubmit={handleReturnSubmit} className="space-y-4">
          <Field label="Next asset status" required>
            <select
              value={returnForm.nextStatus}
              onChange={(e) => setReturnForm((f) => ({ ...f, nextStatus: e.target.value }))}
              className={inputClass}
            >
              <option value="AVAILABLE">Available (Stockroom)</option>
              <option value="IN_MAINTENANCE">In Maintenance (Repair)</option>
              <option value="RETIRED">Retired</option>
            </select>
          </Field>
          <Field label="Condition on return">
            <input
              value={returnForm.conditionIn}
              onChange={(e) => setReturnForm((f) => ({ ...f, conditionIn: e.target.value }))}
              className={inputClass}
            />
          </Field>
          <Field label="Notes">
            <textarea
              rows={2}
              value={returnForm.notes}
              onChange={(e) => setReturnForm((f) => ({ ...f, notes: e.target.value }))}
              className={inputClass}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReturnTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700">
              Cancel
            </button>
            <button type="submit" disabled={isSaving} className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-60">
              {isSaving ? 'Returning...' : 'Confirm Return'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Asset Detail & Assignment History Modal */}
      <Modal
        isOpen={Boolean(detailAsset)}
        onClose={() => setDetailAsset(null)}
        title={detailAsset?.assetName || 'Asset Details'}
        subtitle={detailAsset?.assetTag}
        size="lg"
      >
        {detailAsset ? (
          <div className="space-y-5">
            <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
              <Detail label="Category" value={ASSET_CATEGORY_LABELS[detailAsset.category]} />
              <Detail label="Status" value={<StatusBadge variant={detailAsset.status} label={ASSET_STATUS_LABELS[detailAsset.status]} dot />} />
              <Detail label="Serial Number" value={<span className="font-mono text-xs">{detailAsset.serialNumber}</span>} />
              <Detail label="Brand / Model" value={`${detailAsset.brand} ${detailAsset.model}`} />
              <Detail label="Location" value={detailAsset.location || '—'} />
              <Detail label="Warranty Expiry" value={formatDate(detailAsset.warrantyExpiry)} />
              <Detail label="Purchase Date" value={formatDate(detailAsset.purchaseDate)} />
              <Detail label="Linked Tickets" value={String(detailAsset.counts?.tickets ?? 0)} />
              <Detail label="Linked Incidents" value={String(detailAsset.counts?.incidents ?? 0)} />
            </dl>
            {detailAsset.notes ? (
              <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">{detailAsset.notes}</div>
            ) : null}

            {isAdmin ? (
              <div className="border-t border-slate-200 pt-4">
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Assignment History ({detailHistory.length})
                </h3>
                {detailHistory.length === 0 ? (
                  <p className="text-xs text-slate-500">This asset has never been assigned.</p>
                ) : (
                  <div className="space-y-2">
                    {detailHistory.map((h) => (
                      <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs">
                        <div>
                          <span className="font-semibold text-slate-900">{h.user.fullName}</span>{' '}
                          <span className="text-slate-500">({h.user.employeeCode})</span>
                          {h.conditionOut ? <span className="block text-slate-500">Out: {h.conditionOut}</span> : null}
                          {h.conditionIn ? <span className="block text-slate-500">In: {h.conditionIn}</span> : null}
                        </div>
                        <div className="text-right text-slate-500">
                          <div>{formatDateTime(h.assignedAt)}</div>
                          <div>{h.isActive ? <StatusBadge variant="active" label="Current holder" /> : `Returned ${formatDateTime(h.returnedAt)}`}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

function AssetForm({ form, setForm, errors, isSaving, showStatus = false, onCancel, onSubmit, submitLabel }) {
  return (
    <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
      <Field label="Asset name" required error={errors.assetName}>
        <input required value={form.assetName || ''} onChange={(e) => setForm((f) => ({ ...f, assetName: e.target.value }))} placeholder="Dell Latitude 5540" className={inputClass} />
      </Field>
      <Field label="Hostname" error={errors.hostname}>
        <input value={form.hostname || ''} onChange={(e) => setForm((f) => ({ ...f, hostname: e.target.value }))} placeholder="LAP-FIN-0042" className={inputClass} />
      </Field>
      <Field label="Category" required error={errors.category}>
        <select value={form.category || 'LAPTOP'} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} className={inputClass}>
          {ASSET_CATEGORY_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </Field>
      <Field label="Brand" required error={errors.brand}>
        <input required value={form.brand || ''} onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))} className={inputClass} />
      </Field>
      <Field label="Manufacturer" error={errors.manufacturer}>
        <input value={form.manufacturer || ''} onChange={(e) => setForm((f) => ({ ...f, manufacturer: e.target.value }))} className={inputClass} />
      </Field>
      <Field label="Model" required error={errors.model}>
        <input required value={form.model || ''} onChange={(e) => setForm((f) => ({ ...f, model: e.target.value }))} className={inputClass} />
      </Field>
      <Field label="Serial number" required error={errors.serialNumber}>
        <input required value={form.serialNumber || ''} onChange={(e) => setForm((f) => ({ ...f, serialNumber: e.target.value }))} className={inputClass} />
      </Field>
      <Field label="Department" error={errors.department}>
        <input value={form.department || ''} onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))} placeholder="Finance / Engineering" className={inputClass} />
      </Field>
      <Field label="Location" error={errors.location}>
        <input value={form.location || ''} onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))} placeholder="HQ — Stockroom A" className={inputClass} />
      </Field>
      <Field label="Vendor" error={errors.vendor}>
        <input value={form.vendor || ''} onChange={(e) => setForm((f) => ({ ...f, vendor: e.target.value }))} className={inputClass} />
      </Field>
      <Field label="Purchase date" error={errors.purchaseDate}>
        <input type="date" value={form.purchaseDate || ''} onChange={(e) => setForm((f) => ({ ...f, purchaseDate: e.target.value }))} className={inputClass} />
      </Field>
      <Field label="Purchase cost" error={errors.purchaseCost}>
        <input type="number" step="0.01" min="0" value={form.purchaseCost ?? ''} onChange={(e) => setForm((f) => ({ ...f, purchaseCost: e.target.value }))} className={inputClass} />
      </Field>
      <Field label="Warranty expiry" error={errors.warrantyExpiry}>
        <input type="date" value={form.warrantyExpiry || ''} onChange={(e) => setForm((f) => ({ ...f, warrantyExpiry: e.target.value }))} className={inputClass} />
      </Field>
      {showStatus ? (
        <Field label="Status (use Assign/Return for ownership)">
          <select value={form.status || 'AVAILABLE'} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))} className={inputClass}>
            {ASSET_STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </Field>
      ) : null}
      <div className={showStatus ? '' : 'sm:col-span-2'}>
        <Field label="Notes" error={errors.notes}>
          <textarea rows={2} value={form.notes || ''} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} className={inputClass} />
        </Field>
      </div>
      <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 sm:col-span-2">
        <button type="button" onClick={onCancel} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700">
          Cancel
        </button>
        <button type="submit" disabled={isSaving} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">
          {isSaving ? 'Saving...' : submitLabel}
        </button>
      </div>
    </form>
  );
}

function Field({ label, required, error, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-slate-700">
        {label} {required ? <span className="text-rose-500">*</span> : null}
      </span>
      {children}
      {error ? <span className="mt-1 block text-xs text-rose-600">{error}</span> : null}
    </label>
  );
}

function Detail({ label, value }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-0.5 font-medium text-slate-900">{value}</dd>
    </div>
  );
}
