import { useCallback, useEffect, useState } from 'react';
import { HardDrive, Ticket } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge } from '../components/StatusBadge';
import { listMyAssets } from '../services/assetService';
import { ASSET_CATEGORY_LABELS, ASSET_STATUS_LABELS } from '../utils/constants';
import { extractApiErrorMessage, formatDate, formatDateTime } from '../utils/formatters';

export function MyAssetsPage() {
  const [includeHistory, setIncludeHistory] = useState(false);
  const [assignments, setAssignments] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const items = await listMyAssets(includeHistory);
      setAssignments(items);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Unable to load your assigned IT assets.'));
    } finally {
      setIsLoading(false);
    }
  }, [includeHistory]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <PageHeader
        title="My Assigned IT Assets"
        description="Hardware currently issued to your account and optional past assignment history."
        actions={
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={includeHistory}
              onChange={(e) => setIncludeHistory(e.target.checked)}
            />
            Show returned assets
          </label>
        }
      />

      {isLoading ? (
        <LoadingSpinner label="Loading assigned hardware..." />
      ) : error ? (
        <ErrorState title="Could not load assets" message={error} onRetry={load} />
      ) : assignments.length === 0 ? (
        <EmptyState
          icon={HardDrive}
          title="No IT assets assigned"
          description="When IT assigns a laptop, monitor, or peripheral to you, it will appear here automatically."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {assignments.map((item) => {
            const isReturned = Boolean(item.returnedAt);
            return (
              <div
                key={item.assignmentId}
                className={`flex flex-col justify-between rounded-xl border p-5 shadow-card ${
                  isReturned ? 'border-slate-200 bg-slate-50/70' : 'border-slate-200 bg-white'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800">
                      {item.asset.assetTag}
                    </span>
                    <StatusBadge
                      variant={isReturned ? 'RETIRED' : item.asset.status}
                      label={isReturned ? 'Returned' : ASSET_STATUS_LABELS[item.asset.status]}
                      dot
                    />
                  </div>
                  <h2 className="mt-3 text-base font-semibold text-slate-900">{item.asset.assetName}</h2>
                  <p className="text-xs text-slate-500">
                    {ASSET_CATEGORY_LABELS[item.asset.category]} · {item.asset.brand} {item.asset.model}
                  </p>
                  <dl className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs">
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Serial Number</dt>
                      <dd className="font-mono text-slate-800">{item.asset.serialNumber}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Warranty Expiry</dt>
                      <dd className="text-slate-800">{formatDate(item.asset.warrantyExpiry)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Assigned On</dt>
                      <dd className="text-slate-800">{formatDateTime(item.assignedAt)}</dd>
                    </div>
                    {isReturned ? (
                      <div className="flex justify-between">
                        <dt className="text-slate-500">Returned On</dt>
                        <dd className="text-slate-800">{formatDateTime(item.returnedAt)}</dd>
                      </div>
                    ) : null}
                  </dl>
                </div>

                {!isReturned ? (
                  <Link
                    to={`/tickets/new?assetId=${item.asset.id}`}
                    className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <Ticket className="h-3.5 w-3.5 text-brand-600" />
                    Report Issue with Asset
                  </Link>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
