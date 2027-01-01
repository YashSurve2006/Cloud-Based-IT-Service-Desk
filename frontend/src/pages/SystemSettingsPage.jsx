import { useCallback, useEffect, useState } from 'react';
import { BellRing, Building2, Clock, RotateCcw, Save, SlidersHorizontal } from 'lucide-react';
import { ErrorState } from '../components/ErrorState';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { PageHeader } from '../components/PageHeader';
import { useToast } from '../hooks/useToast';
import { listSettings, updateSettings } from '../services/settingsService';
import { extractApiErrorMessage, formatDateTime } from '../utils/formatters';

const GROUPS = [
  {
    id: 'organization',
    title: 'Organization Preferences',
    subtitle: 'Portal identity and primary IT support contact.',
    icon: Building2,
    keys: ['organization_name', 'support_contact_email'],
  },
  {
    id: 'sla',
    title: 'SLA Policies (Target Hours)',
    subtitle: 'Automatically applied to new tickets and priority changes.',
    icon: Clock,
    keys: ['sla_hours_critical', 'sla_hours_high', 'sla_hours_medium', 'sla_hours_low'],
  },
  {
    id: 'tickets',
    title: 'Ticket Rules & Attachment Limits',
    subtitle: 'Governs reopen policy, technician self-assignment, and Phase 6 upload limits.',
    icon: SlidersHorizontal,
    keys: [
      'ticket_reopen_window_days',
      'allow_technician_self_assign',
      'max_attachment_size_mb',
      'max_attachments_per_ticket',
    ],
  },
  {
    id: 'incidents',
    title: 'Incident & Cloud Notification Settings',
    subtitle: 'Controls automated administrator alerting and Amazon SNS delivery toggle.',
    icon: BellRing,
    keys: ['incident_auto_alert_severity', 'sns_notifications_enabled'],
  },
];

const FRIENDLY_LABELS = {
  organization_name: 'Organization Name',
  support_contact_email: 'IT Support Contact Email',
  sla_hours_critical: 'CRITICAL Priority SLA (hours)',
  sla_hours_high: 'HIGH Priority SLA (hours)',
  sla_hours_medium: 'MEDIUM Priority SLA (hours)',
  sla_hours_low: 'LOW Priority SLA (hours)',
  ticket_reopen_window_days: 'Reopen Window After Close (days)',
  allow_technician_self_assign: 'Allow Technician Self-Assignment',
  max_attachment_size_mb: 'Max Attachment Size (MB)',
  max_attachments_per_ticket: 'Max Attachments per Ticket',
  incident_auto_alert_severity: 'Auto-Alert Minimum Incident Severity',
  sns_notifications_enabled: 'Amazon SNS Email Notifications Enabled',
};

export function SystemSettingsPage() {
  const { toast } = useToast();
  const [originalList, setOriginalList] = useState([]);
  const [draft, setDraft] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  const loadSettings = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const items = await listSettings();
      setOriginalList(items);
      const map = {};
      for (const s of items) map[s.key] = s.value;
      setDraft(map);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Unable to load system settings.'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const byKey = new Map(originalList.map((s) => [s.key, s]));
  const dirtyKeys = originalList
    .filter((s) => draft[s.key] !== s.value)
    .map((s) => s.key);

  function handleReset() {
    const map = {};
    for (const s of originalList) map[s.key] = s.value;
    setDraft(map);
  }

  async function handleSave(e) {
    e.preventDefault();
    if (dirtyKeys.length === 0) return;

    setIsSaving(true);
    try {
      const payload = dirtyKeys.map((key) => {
        const meta = byKey.get(key);
        const val = meta.valueType === 'NUMBER' ? Number(draft[key]) : draft[key];
        return { key, value: val };
      });
      const result = await updateSettings(payload);
      setOriginalList(result.settings);
      const nextDraft = {};
      for (const s of result.settings) nextDraft[s.key] = s.value;
      setDraft(nextDraft);
      toast.success(`Saved ${result.changedCount} setting change(s) and recorded in Activity Logs.`);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Could not save settings.'));
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) return <LoadingSpinner label="Loading system settings..." />;
  if (error) return <ErrorState title="Could not load settings" message={error} onRetry={loadSettings} />;

  return (
    <form onSubmit={handleSave}>
      <PageHeader
        title="System Settings"
        description="Configure SLA policies, ticket workflows, incident alert rules, and organization preferences. Every change is audited."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={dirtyKeys.length === 0 || isSaving}
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
            <button
              type="submit"
              disabled={dirtyKeys.length === 0 || isSaving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-700 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {isSaving ? 'Saving...' : dirtyKeys.length > 0 ? `Save ${dirtyKeys.length} Change(s)` : 'All Saved'}
            </button>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        {GROUPS.map((group) => {
          const Icon = group.icon;
          const groupItems = group.keys.map((k) => byKey.get(k)).filter(Boolean);
          if (groupItems.length === 0) return null;

          return (
            <section key={group.id} className="rounded-xl border border-slate-200 bg-white p-6 shadow-card">
              <div className="mb-5 flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                  <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">{group.title}</h2>
                  <p className="text-xs text-slate-500">{group.subtitle}</p>
                </div>
              </div>

              <div className="space-y-4">
                {groupItems.map((setting) => {
                  const isDirty = draft[setting.key] !== setting.value;
                  return (
                    <div
                      key={setting.key}
                      className={`rounded-lg border p-3.5 transition ${
                        isDirty ? 'border-brand-300 bg-brand-50/40' : 'border-slate-200 bg-slate-50/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <label htmlFor={`setting-${setting.key}`} className="text-xs font-semibold text-slate-800">
                          {FRIENDLY_LABELS[setting.key] || setting.key}
                        </label>
                        {setting.valueType === 'BOOLEAN' ? (
                          <input
                            id={`setting-${setting.key}`}
                            type="checkbox"
                            checked={Boolean(draft[setting.key])}
                            onChange={(e) => setDraft((d) => ({ ...d, [setting.key]: e.target.checked }))}
                            className="h-4 w-4 rounded border-slate-300 text-brand-600"
                          />
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">{setting.description}</p>

                      {setting.key === 'incident_auto_alert_severity' ? (
                        <select
                          id={`setting-${setting.key}`}
                          value={String(draft[setting.key] ?? 'CRITICAL')}
                          onChange={(e) => setDraft((d) => ({ ...d, [setting.key]: e.target.value }))}
                          className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-500"
                        >
                          <option value="CRITICAL">CRITICAL only</option>
                          <option value="HIGH">HIGH and CRITICAL</option>
                        </select>
                      ) : setting.valueType === 'NUMBER' ? (
                        <input
                          id={`setting-${setting.key}`}
                          type="number"
                          value={draft[setting.key] ?? ''}
                          onChange={(e) =>
                            setDraft((d) => ({
                              ...d,
                              [setting.key]: e.target.value === '' ? '' : Number(e.target.value),
                            }))
                          }
                          className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-brand-500"
                        />
                      ) : setting.valueType === 'STRING' ? (
                        <input
                          id={`setting-${setting.key}`}
                          type="text"
                          value={String(draft[setting.key] ?? '')}
                          onChange={(e) => setDraft((d) => ({ ...d, [setting.key]: e.target.value }))}
                          className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-500"
                        />
                      ) : null}

                      {setting.updatedAt ? (
                        <p className="mt-1.5 text-[10px] text-slate-400">
                          Last updated {formatDateTime(setting.updatedAt)}
                          {setting.updatedByName ? ` by ${setting.updatedByName}` : ''}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </form>
  );
}
