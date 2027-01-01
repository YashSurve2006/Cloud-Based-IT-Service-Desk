import { useCallback, useEffect, useState } from 'react';
import { Plus, Search, ShieldAlert } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { DataTable } from '../components/DataTable';
import { ErrorState } from '../components/ErrorState';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../hooks/useAuth';
import { useDebounce } from '../hooks/useDebounce';
import { useToast } from '../hooks/useToast';
import { listAssets } from '../services/assetService';
import { createIncident, listIncidents } from '../services/incidentService';
import { listTechnicians } from '../services/userService';
import {
  INCIDENT_SEVERITY_LABELS,
  INCIDENT_SEVERITY_OPTIONS,
  INCIDENT_STATUS_LABELS,
  INCIDENT_STATUS_OPTIONS,
  ROLES,
} from '../utils/constants';
import { extractApiErrorMessage, extractValidationErrors, formatDateTime } from '../utils/formatters';

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500';

export function IncidentsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const isAdmin = user?.roleCode === ROLES.ADMIN;

  const [incidents, setIncidents] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 15, totalItems: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const debouncedSearch = useDebounce(searchInput, 300);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [technicians, setTechnicians] = useState([]);
  const [availableAssets, setAvailableAssets] = useState([]);
  const [form, setForm] = useState({
    title: '',
    description: '',
    severity: 'HIGH',
    affectedService: '',
    assignedTo: '',
    affectedAssetIds: [],
  });
  const [formErrors, setFormErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);

  const loadIncidents = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const result = await listIncidents({
        page,
        limit: 15,
        severity: severityFilter || undefined,
        status: statusFilter || undefined,
        search: debouncedSearch || undefined,
      });
      setIncidents(result.incidents);
      setMeta(result.meta);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Unable to load incidents.'));
    } finally {
      setIsLoading(false);
    }
  }, [page, severityFilter, statusFilter, debouncedSearch]);

  useEffect(() => {
    loadIncidents();
  }, [loadIncidents]);

  useEffect(() => {
    if (!isAdmin || !createOpen) return;
    Promise.all([listTechnicians(), listAssets({ limit: 100 })])
      .then(([techs, assetRes]) => {
        setTechnicians(techs);
        setAvailableAssets(assetRes.assets);
      })
      .catch(() => {});
  }, [isAdmin, createOpen]);

  function toggleAssetId(assetId) {
    setForm((prev) => {
      const exists = prev.affectedAssetIds.includes(assetId);
      return {
        ...prev,
        affectedAssetIds: exists
          ? prev.affectedAssetIds.filter((x) => x !== assetId)
          : [...prev.affectedAssetIds, assetId],
      };
    });
  }

  async function handleCreateSubmit(e) {
    e.preventDefault();
    setIsSaving(true);
    setFormErrors({});
    try {
      const created = await createIncident({
        title: form.title.trim(),
        description: form.description.trim(),
        severity: form.severity,
        affectedService: form.affectedService.trim() || null,
        assignedTo: form.assignedTo ? Number(form.assignedTo) : null,
        affectedAssetIds: form.affectedAssetIds,
      });
      toast.success(`Incident ${created.incidentNumber} logged.`);
      setCreateOpen(false);
      navigate(`/incidents/${created.id}`);
    } catch (err) {
      setFormErrors(extractValidationErrors(err));
      toast.error(extractApiErrorMessage(err, 'Unable to create incident.'));
    } finally {
      setIsSaving(false);
    }
  }

  const columns = [
    {
      key: 'incidentNumber',
      label: 'Incident ID',
      render: (row) => (
        <Link
          to={`/incidents/${row.id}`}
          className="font-mono text-xs font-semibold text-brand-700 hover:underline"
        >
          {row.incidentNumber}
        </Link>
      ),
    },
    {
      key: 'title',
      label: 'Incident',
      cellClassName: 'max-w-[300px] whitespace-normal',
      render: (row) => (
        <Link to={`/incidents/${row.id}`} className="group block">
          <p className="truncate font-medium text-slate-900 group-hover:text-brand-700">{row.title}</p>
          <p className="text-xs text-slate-500">
            {row.affectedService || 'General Infrastructure'} · {row.affectedAssetCount} asset(s)
          </p>
        </Link>
      ),
    },
    {
      key: 'severity',
      label: 'Severity',
      render: (row) => (
        <StatusBadge variant={row.severity} label={INCIDENT_SEVERITY_LABELS[row.severity]} dot />
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <StatusBadge variant={row.status} label={INCIDENT_STATUS_LABELS[row.status]} />
      ),
    },
    {
      key: 'assignee',
      label: 'Lead Technician',
      render: (row) =>
        row.assignee ? (
          <span className="text-xs font-medium text-slate-700">{row.assignee.fullName}</span>
        ) : (
          <span className="text-xs italic text-slate-400">Unassigned</span>
        ),
    },
    {
      key: 'detectedAt',
      label: 'Detected',
      render: (row) => <span className="text-xs text-slate-500">{formatDateTime(row.detectedAt)}</span>,
    },
    {
      key: 'actions',
      label: 'Actions',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (row) => (
        <Link
          to={`/incidents/${row.id}`}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Investigate
        </Link>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title={isAdmin ? 'Incident Management' : 'Assigned Incidents'}
        description="Coordinate major service disruptions, root-cause analysis, and impacted infrastructure."
        badge={
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-medium text-slate-600 tabular-nums">
            {meta.totalItems} incidents
          </span>
        }
        actions={
          isAdmin ? (
            <button
              type="button"
              onClick={() => {
                setFormErrors({});
                setForm({ title: '', description: '', severity: 'HIGH', affectedService: '', assignedTo: '', affectedAssetIds: [] });
                setCreateOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-rose-700"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Report Incident
            </button>
          ) : null
        }
      />

      <div className="mb-4 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setPage(1);
            }}
            placeholder="Search incident ID, title, or affected service..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500"
          />
        </div>
        <select
          value={severityFilter}
          onChange={(e) => {
            setSeverityFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by severity"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">All severities</option>
          {INCIDENT_SEVERITY_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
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
          {INCIDENT_STATUS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      {error ? (
        <ErrorState title="Could not load incidents" message={error} onRetry={loadIncidents} />
      ) : (
        <DataTable
          columns={columns}
          rows={incidents}
          isLoading={isLoading}
          meta={meta}
          onPageChange={setPage}
          emptyTitle="No incidents recorded"
          emptyDescription={
            isAdmin
              ? 'No infrastructure incidents match the current filters.'
              : 'No incidents are currently assigned to you.'
          }
          emptyAction={
            isAdmin ? (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-rose-700"
              >
                <ShieldAlert className="h-4 w-4" />
                Report Incident
              </button>
            ) : null
          }
        />
      )}

      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Report Infrastructure Incident"
        subtitle="CRITICAL incidents immediately alert all active administrators."
        size="lg"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="inc-title" className="mb-1.5 block text-xs font-medium text-slate-700">
                Incident headline <span className="text-rose-500">*</span>
              </label>
              <input
                id="inc-title"
                required
                minLength={5}
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="e.g., Floor 3 core switch packet loss"
                className={inputClass}
              />
              {formErrors.title ? <p className="mt-1 text-xs text-rose-600">{formErrors.title}</p> : null}
            </div>
            <div>
              <label htmlFor="inc-sev" className="mb-1.5 block text-xs font-medium text-slate-700">
                Severity <span className="text-rose-500">*</span>
              </label>
              <select
                id="inc-sev"
                value={form.severity}
                onChange={(e) => setForm((f) => ({ ...f, severity: e.target.value }))}
                className={inputClass}
              >
                {INCIDENT_SEVERITY_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="inc-svc" className="mb-1.5 block text-xs font-medium text-slate-700">
                Affected service
              </label>
              <input
                id="inc-svc"
                value={form.affectedService}
                onChange={(e) => setForm((f) => ({ ...f, affectedService: e.target.value }))}
                placeholder="e.g., Corporate Wi-Fi / VPN"
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="inc-tech" className="mb-1.5 block text-xs font-medium text-slate-700">
                Lead technician (optional)
              </label>
              <select
                id="inc-tech"
                value={form.assignedTo}
                onChange={(e) => setForm((f) => ({ ...f, assignedTo: e.target.value }))}
                className={inputClass}
              >
                <option value="">Assign later</option>
                {technicians.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.fullName} ({t.roleCode})
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="inc-desc" className="mb-1.5 block text-xs font-medium text-slate-700">
                Impact description <span className="text-rose-500">*</span>
              </label>
              <textarea
                id="inc-desc"
                required
                minLength={10}
                rows={3}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className={inputClass}
              />
            </div>
            {availableAssets.length > 0 ? (
              <div className="sm:col-span-2">
                <p className="mb-1.5 text-xs font-medium text-slate-700">
                  Affected IT assets ({form.affectedAssetIds.length} selected)
                </p>
                <div className="grid max-h-36 gap-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2.5 sm:grid-cols-2">
                  {availableAssets.map((a) => (
                    <label key={a.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-slate-50">
                      <input
                        type="checkbox"
                        checked={form.affectedAssetIds.includes(a.id)}
                        onChange={() => toggleAssetId(a.id)}
                      />
                      <span className="font-mono font-medium text-slate-800">{a.assetTag}</span>
                      <span className="truncate text-slate-600">{a.assetName}</span>
                    </label>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700">
              Cancel
            </button>
            <button type="submit" disabled={isSaving} className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-60">
              {isSaving ? 'Creating...' : 'Create Incident'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
