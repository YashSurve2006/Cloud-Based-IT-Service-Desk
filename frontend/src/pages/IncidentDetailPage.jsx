import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  HardDrive,
  Plus,
  Save,
  UserPlus,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { ErrorState } from '../components/ErrorState';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { listAssets } from '../services/assetService';
import {
  addIncidentNote,
  assignIncident,
  getIncidentById,
  listIncidentHistory,
  replaceIncidentAssets,
  transitionIncidentStatus,
  updateIncident,
} from '../services/incidentService';
import { listTechnicians } from '../services/userService';
import {
  ASSET_CATEGORY_LABELS,
  INCIDENT_ACTION_LABELS,
  INCIDENT_SEVERITY_LABELS,
  INCIDENT_STATUS_LABELS,
  INCIDENT_STATUSES,
  ROLES,
} from '../utils/constants';
import { extractApiErrorMessage, formatDateTime } from '../utils/formatters';

const NEXT_ACTIONS = {
  OPEN: [{ to: INCIDENT_STATUSES.INVESTIGATING, label: 'Start Investigating', adminOnly: false }],
  INVESTIGATING: [
    { to: INCIDENT_STATUSES.IDENTIFIED, label: 'Mark Identified', adminOnly: false },
    { to: INCIDENT_STATUSES.RESOLVED, label: 'Resolve Incident', adminOnly: false, needsResolution: true },
  ],
  IDENTIFIED: [
    { to: INCIDENT_STATUSES.MONITORING, label: 'Move to Monitoring', adminOnly: false },
    { to: INCIDENT_STATUSES.RESOLVED, label: 'Resolve Incident', adminOnly: false, needsResolution: true },
  ],
  MONITORING: [
    { to: INCIDENT_STATUSES.RESOLVED, label: 'Resolve Incident', adminOnly: false, needsResolution: true },
    { to: INCIDENT_STATUSES.INVESTIGATING, label: 'Back to Investigating', adminOnly: false },
  ],
  RESOLVED: [
    { to: INCIDENT_STATUSES.CLOSED, label: 'Close Incident', adminOnly: true },
    { to: INCIDENT_STATUSES.REOPENED, label: 'Reopen', adminOnly: false },
  ],
  CLOSED: [{ to: INCIDENT_STATUSES.REOPENED, label: 'Reopen', adminOnly: true }],
  REOPENED: [{ to: INCIDENT_STATUSES.INVESTIGATING, label: 'Resume Investigation', adminOnly: false }],
};

export function IncidentDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.roleCode === ROLES.ADMIN;

  const [incident, setIncident] = useState(null);
  const [history, setHistory] = useState([]);
  const [technicians, setTechnicians] = useState([]);
  const [allAssets, setAllAssets] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const [notesForm, setNotesForm] = useState({
    investigationNotes: '',
    rootCause: '',
    resolutionDetails: '',
  });
  const [timelineNote, setTimelineNote] = useState('');

  const [assignOpen, setAssignOpen] = useState(false);
  const [selectedAssigneeId, setSelectedAssigneeId] = useState('');

  const [resolveOpen, setResolveOpen] = useState(false);
  const [resolveText, setResolveText] = useState('');

  const [assetsModalOpen, setAssetsModalOpen] = useState(false);
  const [selectedAssetIds, setSelectedAssetIds] = useState([]);

  const [isMutating, setIsMutating] = useState(false);

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const [incData, histData] = await Promise.all([
        getIncidentById(id),
        listIncidentHistory(id),
      ]);
      setIncident(incData);
      setHistory(histData);
      setNotesForm({
        investigationNotes: incData.investigationNotes || '',
        rootCause: incData.rootCause || '',
        resolutionDetails: incData.resolutionDetails || '',
      });
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Unable to load incident.'));
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!isAdmin) return;
    Promise.all([listTechnicians(), listAssets({ limit: 100 })])
      .then(([techs, aRes]) => {
        setTechnicians(techs);
        setAllAssets(aRes.assets);
      })
      .catch(() => {});
  }, [isAdmin]);

  async function handleSaveNotes(e) {
    e.preventDefault();
    setIsMutating(true);
    try {
      await updateIncident(incident.id, {
        investigationNotes: notesForm.investigationNotes.trim() || null,
        rootCause: notesForm.rootCause.trim() || null,
        resolutionDetails: notesForm.resolutionDetails.trim() || null,
      });
      toast.success('Investigation notes saved.');
      await loadAll();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Could not save notes.'));
    } finally {
      setIsMutating(false);
    }
  }

  async function handleTransition(toStatus, resolutionDetails) {
    setIsMutating(true);
    try {
      await transitionIncidentStatus(incident.id, { status: toStatus, resolutionDetails });
      toast.success(`Incident moved to ${INCIDENT_STATUS_LABELS[toStatus]}.`);
      setResolveOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Status change failed.'));
    } finally {
      setIsMutating(false);
    }
  }

  async function handleAssign(e) {
    e.preventDefault();
    if (!selectedAssigneeId) return;
    setIsMutating(true);
    try {
      await assignIncident(incident.id, Number(selectedAssigneeId));
      toast.success('Lead technician assigned.');
      setAssignOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Assignment failed.'));
    } finally {
      setIsMutating(false);
    }
  }

  async function handleAddNote(e) {
    e.preventDefault();
    if (timelineNote.trim().length < 3) return;
    setIsMutating(true);
    try {
      const updatedHistory = await addIncidentNote(incident.id, timelineNote.trim());
      setHistory(updatedHistory);
      setTimelineNote('');
      toast.success('Timeline entry added.');
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Could not add timeline note.'));
    } finally {
      setIsMutating(false);
    }
  }

  async function handleSaveAssets(e) {
    e.preventDefault();
    setIsMutating(true);
    try {
      await replaceIncidentAssets(incident.id, selectedAssetIds);
      toast.success('Affected assets updated.');
      setAssetsModalOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Could not update linked assets.'));
    } finally {
      setIsMutating(false);
    }
  }

  if (isLoading) return <LoadingSpinner label="Loading incident..." />;
  if (error || !incident) {
    return (
      <div>
        <Link to="/incidents" className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to incidents
        </Link>
        <ErrorState title="Unable to open incident" message={error || 'Incident not found.'} onRetry={loadAll} />
      </div>
    );
  }

  const actions = (NEXT_ACTIONS[incident.status] || []).filter((a) => !a.adminOnly || isAdmin);

  return (
    <div>
      <Link to="/incidents" className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to incidents
      </Link>

      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-6 shadow-card">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800">
                {incident.incidentNumber}
              </span>
              <StatusBadge variant={incident.severity} label={`${INCIDENT_SEVERITY_LABELS[incident.severity]} Severity`} dot />
              <StatusBadge variant={incident.status} label={INCIDENT_STATUS_LABELS[incident.status]} />
              {incident.affectedService ? (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                  {incident.affectedService}
                </span>
              ) : null}
            </div>
            <h1 className="mt-3 text-xl font-semibold text-slate-900">{incident.title}</h1>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{incident.description}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedAssigneeId(incident.assignee?.id ? String(incident.assignee.id) : '');
                  setAssignOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {incident.assignee ? 'Reassign Lead' : 'Assign Lead'}
              </button>
            ) : null}

            {actions.map((act) => (
              <button
                key={act.to}
                type="button"
                disabled={isMutating}
                onClick={() => {
                  if (act.needsResolution) {
                    setResolveText(incident.resolutionDetails || '');
                    setResolveOpen(true);
                  } else {
                    handleTransition(act.to);
                  }
                }}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold text-white transition disabled:opacity-60 ${
                  act.to === INCIDENT_STATUSES.RESOLVED
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : act.to === INCIDENT_STATUSES.CLOSED
                      ? 'bg-navy-800 hover:bg-navy-700'
                      : 'bg-brand-600 hover:bg-brand-700'
                }`}
              >
                {act.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <form onSubmit={handleSaveNotes} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-card">
            <h2 className="text-sm font-semibold text-slate-900">Investigation, Root Cause &amp; Resolution</h2>
            <div>
              <label htmlFor="inv-notes" className="mb-1 block text-xs font-medium text-slate-700">Investigation notes</label>
              <textarea
                id="inv-notes"
                rows={3}
                value={notesForm.investigationNotes}
                onChange={(e) => setNotesForm((f) => ({ ...f, investigationNotes: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-500"
              />
            </div>
            <div>
              <label htmlFor="root-cause" className="mb-1 block text-xs font-medium text-slate-700">Root cause</label>
              <textarea
                id="root-cause"
                rows={2}
                value={notesForm.rootCause}
                onChange={(e) => setNotesForm((f) => ({ ...f, rootCause: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-500"
              />
            </div>
            <div>
              <label htmlFor="res-details" className="mb-1 block text-xs font-medium text-slate-700">Resolution details</label>
              <textarea
                id="res-details"
                rows={2}
                value={notesForm.resolutionDetails}
                onChange={(e) => setNotesForm((f) => ({ ...f, resolutionDetails: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-500"
              />
            </div>
            <div className="flex justify-end">
              <button type="submit" disabled={isMutating} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">
                <Save className="h-4 w-4" />
                Save Investigation
              </button>
            </div>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
            <h2 className="mb-4 text-sm font-semibold text-slate-900">Incident Timeline ({history.length})</h2>
            <ol className="space-y-4 border-l border-slate-200 pl-5">
              {history.map((h) => (
                <li key={h.id} className="relative">
                  <span className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-rose-600" />
                  <div className="flex flex-wrap justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900">{INCIDENT_ACTION_LABELS[h.action] || h.action}</span>
                    <span className="text-slate-500">{formatDateTime(h.createdAt)}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">
                    by <span className="font-medium text-slate-800">{h.actor.fullName}</span>
                    {h.oldValue || h.newValue ? ` — ${h.oldValue ? `${h.oldValue} → ` : ''}${h.newValue || ''}` : ''}
                  </p>
                  {h.note ? <p className="mt-1 rounded bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">{h.note}</p> : null}
                </li>
              ))}
            </ol>

            <form onSubmit={handleAddNote} className="mt-5 flex gap-2 border-t border-slate-200 pt-4">
              <input
                value={timelineNote}
                onChange={(e) => setTimelineNote(e.target.value)}
                placeholder="Add timeline update note..."
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-500"
              />
              <button
                type="submit"
                disabled={isMutating || timelineNote.trim().length < 3}
                className="inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-4 py-2 text-sm font-medium text-white hover:bg-navy-700 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                Add Note
              </button>
            </form>
          </div>
        </div>

        <aside className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Metadata</h2>
            <dl className="mt-4 space-y-3 text-xs">
              <Row label="Reported By" value={incident.reporter.fullName} />
              <Row label="Lead Tech" value={incident.assignee ? incident.assignee.fullName : 'Unassigned'} />
              <Row label="Detected" value={formatDateTime(incident.detectedAt)} />
              <Row label="Resolved" value={formatDateTime(incident.resolvedAt)} />
              <Row label="Closed" value={formatDateTime(incident.closedAt)} />
            </dl>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <HardDrive className="h-3.5 w-3.5" />
                Affected Assets ({incident.affectedAssets?.length || 0})
              </h2>
              {isAdmin ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAssetIds((incident.affectedAssets || []).map((a) => a.id));
                    setAssetsModalOpen(true);
                  }}
                  className="text-xs font-semibold text-brand-700 hover:underline"
                >
                  Manage
                </button>
              ) : null}
            </div>
            {incident.affectedAssets?.length ? (
              <ul className="mt-3 space-y-2">
                {incident.affectedAssets.map((a) => (
                  <li key={a.id} className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs">
                    <span className="font-mono font-semibold text-slate-800">{a.assetTag}</span>
                    <span className="block text-slate-600">{a.assetName} · {ASSET_CATEGORY_LABELS[a.category]}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-xs text-slate-500">No IT assets linked to this incident.</p>
            )}
          </div>
        </aside>
      </div>

      {/* Assign Lead Modal */}
      <Modal isOpen={assignOpen} onClose={() => setAssignOpen(false)} title="Assign Lead Technician" size="sm">
        <form onSubmit={handleAssign} className="space-y-4">
          <select
            required
            value={selectedAssigneeId}
            onChange={(e) => setSelectedAssigneeId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          >
            <option value="">Select technician...</option>
            {technicians.map((t) => (
              <option key={t.id} value={t.id}>
                {t.fullName} ({t.roleCode})
              </option>
            ))}
          </select>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAssignOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700">Cancel</button>
            <button type="submit" disabled={isMutating} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">Assign</button>
          </div>
        </form>
      </Modal>

      {/* Resolve Modal */}
      <Modal isOpen={resolveOpen} onClose={() => setResolveOpen(false)} title="Resolve Incident" size="md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleTransition(INCIDENT_STATUSES.RESOLVED, resolveText.trim());
          }}
          className="space-y-4"
        >
          <textarea
            required
            minLength={5}
            rows={4}
            value={resolveText}
            onChange={(e) => setResolveText(e.target.value)}
            placeholder="Describe how service was restored and validated."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setResolveOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700">Cancel</button>
            <button type="submit" disabled={isMutating} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60">
              <CheckCircle2 className="h-4 w-4" />
              Mark Resolved
            </button>
          </div>
        </form>
      </Modal>

      {/* Manage Affected Assets Modal */}
      <Modal isOpen={assetsModalOpen} onClose={() => setAssetsModalOpen(false)} title="Link Affected Assets" size="md">
        <form onSubmit={handleSaveAssets} className="space-y-4">
          <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 p-3">
            {allAssets.map((a) => (
              <label key={a.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={selectedAssetIds.includes(a.id)}
                  onChange={() =>
                    setSelectedAssetIds((prev) =>
                      prev.includes(a.id) ? prev.filter((x) => x !== a.id) : [...prev, a.id]
                    )
                  }
                />
                <span className="font-mono font-semibold text-slate-800">{a.assetTag}</span>
                <span className="text-slate-600">{a.assetName}</span>
              </label>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAssetsModalOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700">Cancel</button>
            <button type="submit" disabled={isMutating} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">Save Assets</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between gap-2">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-slate-800">{value}</dd>
    </div>
  );
}
