import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Hand,
  MessageSquare,
  Plus,
  Search,
  Ticket as TicketIcon,
} from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { DataTable } from '../components/DataTable';
import { ErrorState } from '../components/ErrorState';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../hooks/useAuth';
import { useDebounce } from '../hooks/useDebounce';
import { useToast } from '../hooks/useToast';
import { assignTicket, listTickets } from '../services/ticketService';
import {
  ROLES,
  TICKET_CATEGORY_LABELS,
  TICKET_CATEGORY_OPTIONS,
  TICKET_PRIORITY_LABELS,
  TICKET_PRIORITY_OPTIONS,
  TICKET_STATUS_LABELS,
  TICKET_STATUS_OPTIONS,
} from '../utils/constants';
import { extractApiErrorMessage, formatDateTime } from '../utils/formatters';

export function TicketsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const isAdmin = user?.roleCode === ROLES.ADMIN;
  const isTech = user?.roleCode === ROLES.TECHNICIAN;
  const isEmployee = user?.roleCode === ROLES.EMPLOYEE;

  const scopeParam = searchParams.get('scope') || '';
  const statusParam = searchParams.get('status') || '';
  const priorityParam = searchParams.get('priority') || '';
  const categoryParam = searchParams.get('category') || '';
  const unassignedParam = searchParams.get('unassigned') || '';
  const overdueParam = searchParams.get('overdue') || '';
  const sortByParam = searchParams.get('sortBy') || 'created_at';
  const sortDirParam = searchParams.get('sortDir') || 'desc';
  const pageParam = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);

  const [searchInput, setSearchInput] = useState(searchParams.get('search') || '');
  const debouncedSearch = useDebounce(searchInput, 300);

  const [tickets, setTickets] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 15, totalItems: 0, totalPages: 1 });
  const [permissions, setPermissions] = useState({ canSelfAssign: false });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [claimingId, setClaimingId] = useState(null);

  const updateParams = useCallback(
    (patch) => {
      const next = new URLSearchParams(searchParams);
      for (const [k, v] of Object.entries(patch)) {
        if (v === '' || v === null || v === undefined) next.delete(k);
        else next.set(k, String(v));
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const loadTickets = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const result = await listTickets({
        page: pageParam,
        limit: 15,
        scope: scopeParam || undefined,
        status: statusParam || undefined,
        priority: priorityParam || undefined,
        category: categoryParam || undefined,
        unassigned: unassignedParam || undefined,
        overdue: overdueParam || undefined,
        search: debouncedSearch || undefined,
        sortBy: sortByParam,
        sortDir: sortDirParam,
      });
      setTickets(result.tickets);
      setMeta(result.meta);
      setPermissions(result.permissions);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Unable to load support tickets.'));
    } finally {
      setIsLoading(false);
    }
  }, [
    pageParam,
    scopeParam,
    statusParam,
    priorityParam,
    categoryParam,
    unassignedParam,
    overdueParam,
    debouncedSearch,
    sortByParam,
    sortDirParam,
  ]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  async function handleClaimTicket(ticket) {
    setClaimingId(ticket.id);
    try {
      await assignTicket(ticket.id, user.id, 'Self-assigned from open queue');
      toast.success(`Claimed ${ticket.ticketNumber}. It is now in your assigned queue.`);
      navigate(`/tickets/${ticket.id}`);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Could not claim ticket.'));
    } finally {
      setClaimingId(null);
    }
  }

  function getHeaderInfo() {
    if (isAdmin && unassignedParam === 'true') {
      return {
        title: 'Unassigned Ticket Queue',
        description: 'Open support requests waiting to be routed to a technician.',
      };
    }
    if (isAdmin) {
      return {
        title: 'All Support Tickets',
        description: 'Monitor, triage, assign, and resolve organization-wide IT requests.',
      };
    }
    if (isTech && scopeParam === 'queue') {
      return {
        title: 'Open Unassigned Queue',
        description: 'Claim incoming OPEN tickets to begin troubleshooting.',
      };
    }
    if (isTech) {
      return {
        title: 'My Assigned Tickets',
        description: 'Tickets currently routed to your technician workbench.',
      };
    }
    if (statusParam === 'CLOSED') {
      return {
        title: 'Support History',
        description: 'Your previously closed and completed IT support requests.',
      };
    }
    return {
      title: 'My Support Tickets',
      description: 'Track progress, reply to IT staff, and manage your submitted requests.',
    };
  }

  const headerInfo = getHeaderInfo();

  const columns = [
    {
      key: 'ticketNumber',
      label: 'Ticket ID',
      render: (row) => (
        <Link
          to={`/tickets/${row.id}`}
          className="font-mono text-xs font-semibold text-brand-700 hover:text-brand-600 hover:underline"
        >
          {row.ticketNumber}
        </Link>
      ),
    },
    {
      key: 'title',
      label: 'Subject',
      cellClassName: 'max-w-[300px] whitespace-normal',
      render: (row) => (
        <Link to={`/tickets/${row.id}`} className="group block min-w-[200px]">
          <p className="truncate font-medium text-slate-900 group-hover:text-brand-700">{row.title}</p>
          <p className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
            <span>{TICKET_CATEGORY_LABELS[row.category] || row.category}</span>
            {row.commentCount > 0 ? (
              <span className="inline-flex items-center gap-0.5 text-slate-400">
                <MessageSquare className="h-3 w-3" aria-hidden="true" />
                {row.commentCount}
              </span>
            ) : null}
          </p>
        </Link>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <StatusBadge
          variant={row.status}
          label={TICKET_STATUS_LABELS[row.status] || row.status}
          dot
        />
      ),
    },
    {
      key: 'priority',
      label: 'Priority',
      render: (row) => (
        <StatusBadge
          variant={row.priority}
          label={TICKET_PRIORITY_LABELS[row.priority] || row.priority}
        />
      ),
    },
    ...(isAdmin || isTech
      ? [
          {
            key: 'requester',
            label: 'Requester',
            render: (row) => (
              <div className="text-xs">
                <p className="font-medium text-slate-800">{row.requester.fullName}</p>
                <p className="text-slate-500">{row.requester.department || row.requester.employeeCode}</p>
              </div>
            ),
          },
        ]
      : []),
    {
      key: 'assignee',
      label: 'Assigned To',
      render: (row) =>
        row.assignee ? (
          <span className="text-xs font-medium text-slate-700">{row.assignee.fullName}</span>
        ) : (
          <span className="text-xs italic text-slate-400">Unassigned</span>
        ),
    },
    {
      key: 'dueAt',
      label: 'SLA Target',
      render: (row) => (
        <div className="flex items-center gap-1.5 text-xs">
          {row.isOverdue ? (
            <span className="inline-flex items-center gap-1 rounded bg-rose-50 px-1.5 py-0.5 font-medium text-rose-700 ring-1 ring-rose-600/20">
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              Overdue
            </span>
          ) : (
            <span className="text-slate-500">{formatDateTime(row.dueAt)}</span>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (row) => (
        <div className="inline-flex items-center justify-end gap-1.5">
          {isTech && scopeParam === 'queue' && permissions.canSelfAssign ? (
            <button
              type="button"
              disabled={claimingId === row.id}
              onClick={() => handleClaimTicket(row)}
              className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-brand-700 disabled:opacity-60"
            >
              <Hand className="h-3.5 w-3.5" aria-hidden="true" />
              {claimingId === row.id ? 'Claiming...' : 'Claim'}
            </button>
          ) : null}
          <Link
            to={`/tickets/${row.id}`}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Open
          </Link>
        </div>
      ),
    },
  ];

  const hasFilters = Boolean(statusParam || priorityParam || categoryParam || overdueParam || searchInput);

  return (
    <div>
      <PageHeader
        title={headerInfo.title}
        description={headerInfo.description}
        badge={
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-medium text-slate-600 tabular-nums">
            {meta.totalItems} total
          </span>
        }
        actions={
          isEmployee || isAdmin ? (
            <Link
              to="/tickets/new"
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-brand-700"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create Ticket
            </Link>
          ) : null
        }
      />

      {/* Quick scope tabs for Admin & Technician */}
      {isAdmin ? (
        <div className="mb-4 flex flex-wrap gap-2">
          <TabPill
            active={unassignedParam !== 'true' && !overdueParam}
            onClick={() => updateParams({ unassigned: '', overdue: '', page: 1 })}
          >
            All Tickets
          </TabPill>
          <TabPill
            active={unassignedParam === 'true'}
            onClick={() => updateParams({ unassigned: 'true', status: 'OPEN', overdue: '', page: 1 })}
          >
            Unassigned Queue
          </TabPill>
          <TabPill
            active={overdueParam === 'true'}
            onClick={() => updateParams({ overdue: 'true', unassigned: '', status: '', page: 1 })}
          >
            Overdue SLA
          </TabPill>
        </div>
      ) : null}

      {isTech ? (
        <div className="mb-4 flex flex-wrap gap-2">
          <TabPill
            active={scopeParam !== 'queue'}
            onClick={() => updateParams({ scope: '', page: 1 })}
          >
            My Assigned Tickets
          </TabPill>
          <TabPill
            active={scopeParam === 'queue'}
            onClick={() => updateParams({ scope: 'queue', status: '', page: 1 })}
          >
            Open Queue (Claim)
          </TabPill>
        </div>
      ) : null}

      {/* Filter Bar */}
      <div className="mb-4 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              updateParams({ page: 1 });
            }}
            placeholder="Search ID, title, or requester..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500"
          />
        </div>

        <select
          value={statusParam}
          disabled={isTech && scopeParam === 'queue'}
          onChange={(e) => updateParams({ status: e.target.value, page: 1 })}
          aria-label="Filter by status"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-500 disabled:bg-slate-100"
        >
          <option value="">All statuses</option>
          {TICKET_STATUS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>

        <select
          value={priorityParam}
          onChange={(e) => updateParams({ priority: e.target.value, page: 1 })}
          aria-label="Filter by priority"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-500"
        >
          <option value="">All priorities</option>
          {TICKET_PRIORITY_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>

        <select
          value={categoryParam}
          onChange={(e) => updateParams({ category: e.target.value, page: 1 })}
          aria-label="Filter by category"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-500"
        >
          <option value="">All categories</option>
          {TICKET_CATEGORY_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              updateParams({
                sortBy: sortByParam === 'priority' ? 'created_at' : 'priority',
                sortDir: 'desc',
                page: 1,
              })
            }
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
            {sortByParam === 'priority' ? 'By Priority' : 'By Newest'}
          </button>
          {hasFilters ? (
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                updateParams({
                  status: '',
                  priority: '',
                  category: '',
                  overdue: '',
                  unassigned: '',
                  search: '',
                  page: 1,
                });
              }}
              className="text-xs font-medium text-brand-700 hover:underline"
            >
              Clear
            </button>
          ) : null}
        </div>
      </div>

      {error ? (
        <ErrorState title="Could not load tickets" message={error} onRetry={loadTickets} />
      ) : (
        <DataTable
          columns={columns}
          rows={tickets}
          isLoading={isLoading}
          meta={meta}
          onPageChange={(nextPage) => updateParams({ page: nextPage })}
          emptyTitle="No support tickets found"
          emptyDescription={
            isEmployee
              ? 'You have no matching tickets yet. Create a new ticket to request IT support.'
              : 'No tickets match your current filters.'
          }
          emptyAction={
            isEmployee || isAdmin ? (
              <Link
                to="/tickets/new"
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-brand-700"
              >
                <TicketIcon className="h-4 w-4" aria-hidden="true" />
                Create Ticket
              </Link>
            ) : null
          }
        />
      )}
    </div>
  );
}

function TabPill({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
        active
          ? 'bg-navy-800 text-white shadow-sm'
          : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
      }`}
    >
      {children}
    </button>
  );
}
