import { useCallback, useEffect, useState } from 'react';
import { Code2, Search, ShieldCheck } from 'lucide-react';
import { DataTable } from '../components/DataTable';
import { ErrorState } from '../components/ErrorState';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge } from '../components/StatusBadge';
import { useDebounce } from '../hooks/useDebounce';
import { listActivityLogs } from '../services/activityLogService';
import { extractApiErrorMessage, formatDateTime } from '../utils/formatters';

export function ActivityLogsPage() {
  const [logs, setLogs] = useState([]);
  const [facets, setFacets] = useState({ actions: [], entityTypes: [] });
  const [meta, setMeta] = useState({ page: 1, limit: 20, totalItems: 0, totalPages: 1 });
  const [page, setPage] = useState(1);

  const [searchInput, setSearchInput] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [entityFilter, setEntityFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const debouncedSearch = useDebounce(searchInput, 300);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedLog, setSelectedLog] = useState(null);

  const loadLogs = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const result = await listActivityLogs({
        page,
        limit: 20,
        action: actionFilter || undefined,
        entityType: entityFilter || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate ? `${toDate}T23:59:59.999Z` : undefined,
        search: debouncedSearch || undefined,
      });
      setLogs(result.logs);
      setFacets(result.facets);
      setMeta(result.meta);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Unable to load audit logs.'));
    } finally {
      setIsLoading(false);
    }
  }, [page, actionFilter, entityFilter, fromDate, toDate, debouncedSearch]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const columns = [
    {
      key: 'createdAt',
      label: 'Timestamp',
      render: (row) => <span className="font-mono text-xs text-slate-600">{formatDateTime(row.createdAt)}</span>,
    },
    {
      key: 'action',
      label: 'Action',
      render: (row) => (
        <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
          {row.action}
        </span>
      ),
    },
    {
      key: 'entity',
      label: 'Entity',
      render: (row) => (
        <span className="text-xs font-medium text-slate-700">
          {row.entityType}{row.entityId ? ` #${row.entityId}` : ''}
        </span>
      ),
    },
    {
      key: 'actor',
      label: 'Actor',
      render: (row) =>
        row.actor ? (
          <div className="text-xs">
            <p className="font-medium text-slate-900">{row.actor.fullName}</p>
            <p className="text-slate-500">{row.actor.roleCode || 'USER'}</p>
          </div>
        ) : (
          <span className="text-xs italic text-slate-400">System</span>
        ),
    },
    {
      key: 'description',
      label: 'Description',
      cellClassName: 'max-w-[340px] whitespace-normal',
      render: (row) => <p className="text-xs text-slate-700">{row.description}</p>,
    },
    {
      key: 'meta',
      label: 'Details',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (row) => (
        <button
          type="button"
          onClick={() => setSelectedLog(row)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Code2 className="h-3.5 w-3.5" />
          Inspect
        </button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Activity & Audit Logs"
        description="Searchable immutable record of security, administrative, ticket, asset, incident, and setting mutations."
        badge={
          <StatusBadge
            variant="info"
            label="Read-Only Audit Trail"
            dot
          />
        }
      />

      <div className="mb-4 flex items-center gap-2 rounded-lg border border-brand-100 bg-brand-50/70 px-4 py-2.5 text-xs text-brand-800">
        <ShieldCheck className="h-4 w-4 shrink-0 text-brand-600" />
        <span>
          Audit logs are strictly append-only. Passwords, hashes, tokens, and cookies are never recorded.
        </span>
      </div>

      <div className="mb-4 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setPage(1);
            }}
            placeholder="Search description, action, or actor..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500"
          />
        </div>
        <select
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by action"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">All actions</option>
          {facets.actions.map((a) => (
            <option key={a} value={a}>{a}</option>
          ))}
        </select>
        <select
          value={entityFilter}
          onChange={(e) => {
            setEntityFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by entity type"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">All entities</option>
          {facets.entityTypes.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        <input
          type="date"
          value={fromDate}
          aria-label="From date"
          onChange={(e) => {
            setFromDate(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"
        />
        <input
          type="date"
          value={toDate}
          aria-label="To date"
          onChange={(e) => {
            setToDate(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"
        />
      </div>

      {error ? (
        <ErrorState title="Could not load activity logs" message={error} onRetry={loadLogs} />
      ) : (
        <DataTable
          columns={columns}
          rows={logs}
          isLoading={isLoading}
          meta={meta}
          onPageChange={setPage}
          emptyTitle="No matching audit events"
          emptyDescription="Try broadening your action, entity, or date filters."
        />
      )}

      <Modal
        isOpen={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title={`Audit Event #${selectedLog?.id || ''}`}
        subtitle={selectedLog ? `${selectedLog.action} · ${formatDateTime(selectedLog.createdAt)}` : ''}
        size="md"
      >
        {selectedLog ? (
          <div className="space-y-4 text-xs">
            <dl className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-slate-500">Actor</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {selectedLog.actor ? `${selectedLog.actor.fullName} (${selectedLog.actor.roleCode})` : 'System'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">IP Address</dt>
                <dd className="mt-0.5 font-mono text-slate-800">{selectedLog.ipAddress || '—'}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-slate-500">Description</dt>
                <dd className="mt-0.5 text-slate-800">{selectedLog.description}</dd>
              </div>
              {selectedLog.userAgent ? (
                <div className="col-span-2">
                  <dt className="text-slate-500">User Agent</dt>
                  <dd className="mt-0.5 break-all font-mono text-[11px] text-slate-600">{selectedLog.userAgent}</dd>
                </div>
              ) : null}
            </dl>
            <div>
              <p className="mb-1 font-semibold text-slate-700">Structured Metadata (JSON)</p>
              <pre className="max-h-56 overflow-auto rounded-lg bg-navy-900 p-3 font-mono text-[11px] text-slate-100">
                {selectedLog.metadata ? JSON.stringify(selectedLog.metadata, null, 2) : 'null'}
              </pre>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
