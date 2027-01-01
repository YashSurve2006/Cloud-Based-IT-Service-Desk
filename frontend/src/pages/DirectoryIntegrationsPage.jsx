import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Server } from 'lucide-react';
import { ErrorState } from '../components/ErrorState';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { listIntegrations, syncIntegration, updateIntegration } from '../services/enterpriseService';
import { ROLES } from '../utils/constants';
import { extractApiErrorMessage, formatDateTime } from '../utils/formatters';

export function DirectoryIntegrationsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.roleCode === ROLES.ADMIN;

  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [syncing, setSyncing] = useState(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      setData(await listIntegrations());
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Could not load directory integrations.'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function handleToggle(provider, field, value) {
    try {
      await updateIntegration(provider, { [field]: value });
      toast.success('Permission updated.');
      await load();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Update failed.'));
    }
  }

  async function handleSync(provider) {
    setSyncing(provider);
    try {
      const res = await syncIntegration(provider);
      toast.info(`${provider}: ${res.status} — ${res.message}`);
      await load();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Sync failed.'));
    } finally {
      setSyncing(null);
    }
  }

  if (isLoading) return <LoadingSpinner label="Loading integrations..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Active Directory, Entra ID & LAPS"
        description="Configure non-secret connector metadata, technician reset/unlock permissions, and inspect honest synchronization status."
      />

      <div className="grid gap-5 lg:grid-cols-3">
        {(data?.integrations || []).map((item) => {
          const envState = data?.envStatus?.[item.provider];
          return (
            <section key={item.provider} className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-card">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-navy-900 text-white">
                    <Server className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">{item.displayName}</h2>
                    <p className="font-mono text-[11px] text-slate-400">{item.provider}</p>
                  </div>
                </div>
                <StatusBadge variant={envState?.liveConfigured ? 'RESOLVED' : 'OPEN'} label={envState?.mode || item.lastSyncStatus} />
              </div>

              <div className="mt-4 space-y-2 text-xs text-slate-600">
                <p><strong>Credentials Source:</strong> <span className="font-mono">{item.serviceAccountRef}</span> (server env only)</p>
                <p><strong>Last Sync:</strong> {formatDateTime(item.lastSyncAt)}</p>
                <p className="rounded-lg bg-slate-50 p-2.5 text-[11px] text-slate-600">{item.lastSyncMessage}</p>
              </div>

              <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs">
                {item.provider === 'ACTIVE_DIRECTORY' ? (
                  <>
                    <label className="flex items-center justify-between gap-2">
                      <span>Allow Technician Password Reset</span>
                      <input type="checkbox" disabled={!isAdmin} checked={item.allowTechPasswordReset} onChange={(e) => handleToggle(item.provider, 'allowTechPasswordReset', e.target.checked)} />
                    </label>
                    <label className="flex items-center justify-between gap-2">
                      <span>Allow Technician Account Unlock</span>
                      <input type="checkbox" disabled={!isAdmin} checked={item.allowTechAccountUnlock} onChange={(e) => handleToggle(item.provider, 'allowTechAccountUnlock', e.target.checked)} />
                    </label>
                  </>
                ) : null}
                {item.provider === 'WINDOWS_LAPS' ? (
                  <label className="flex items-center justify-between gap-2">
                    <span>Allow Technician LAPS Access</span>
                    <input type="checkbox" disabled={!isAdmin} checked={item.allowTechLapsAccess} onChange={(e) => handleToggle(item.provider, 'allowTechLapsAccess', e.target.checked)} />
                  </label>
                ) : null}
              </div>

              {isAdmin ? (
                <button
                  type="button"
                  disabled={syncing === item.provider}
                  onClick={() => handleSync(item.provider)}
                  className="mt-5 inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing === item.provider ? 'animate-spin' : ''}`} />
                  {syncing === item.provider ? 'Checking...' : 'Run Sync Check'}
                </button>
              ) : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}
