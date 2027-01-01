import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Lock,
  MessageSquare,
  Paperclip,
  Pencil,
  Play,
  RotateCcw,
  Send,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { ErrorState } from '../components/ErrorState';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { TicketAttachmentsTab } from '../components/TicketAttachmentsTab';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import {
  addTicketComment,
  assignTicket,
  getTicketById,
  listTicketComments,
  listTicketHistory,
  transitionTicketStatus,
  updateTicket,
} from '../services/ticketService';
import { listTechnicians } from '../services/userService';
import {
  ROLE_LABELS,
  ROLES,
  TICKET_ACTION_LABELS,
  TICKET_CATEGORY_LABELS,
  TICKET_CATEGORY_OPTIONS,
  TICKET_PRIORITY_LABELS,
  TICKET_PRIORITY_OPTIONS,
  TICKET_STATUS_LABELS,
  TICKET_STATUSES,
} from '../utils/constants';
import { extractApiErrorMessage, formatDateTime, getInitials } from '../utils/formatters';

export function TicketDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { toast } = useToast();

  const isAdmin = user?.roleCode === ROLES.ADMIN;
  const isTech = user?.roleCode === ROLES.TECHNICIAN;
  const isEmployee = user?.roleCode === ROLES.EMPLOYEE;

  const [ticket, setTicket] = useState(null);
  const [comments, setComments] = useState([]);
  const [history, setHistory] = useState([]);
  const [technicians, setTechnicians] = useState([]);
  const [activeTab, setActiveTab] = useState('comments');

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  // Comment composer
  const [commentBody, setCommentBody] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [isPostingComment, setIsPostingComment] = useState(false);

  // Action modals
  const [assignOpen, setAssignOpen] = useState(false);
  const [selectedAssigneeId, setSelectedAssigneeId] = useState('');
  const [assignNote, setAssignNote] = useState('');

  const [resolveOpen, setResolveOpen] = useState(false);
  const [resolutionNotes, setResolutionNotes] = useState('');

  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({ title: '', description: '', category: '', priority: '' });

  const [isMutating, setIsMutating] = useState(false);

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const [ticketData, commentsData, historyData] = await Promise.all([
        getTicketById(id),
        listTicketComments(id),
        listTicketHistory(id),
      ]);
      setTicket(ticketData);
      setComments(commentsData);
      setHistory(historyData);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Unable to load ticket details.'));
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  const handleAttachmentCountChange = useCallback((cnt) => {
    setTicket((prev) => (prev ? { ...prev, attachmentCount: cnt } : prev));
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (isAdmin) {
      listTechnicians()
        .then(setTechnicians)
        .catch(() => {});
    }
  }, [isAdmin]);

  async function handleStatusTransition(status, extra = {}) {
    setIsMutating(true);
    try {
      await transitionTicketStatus(ticket.id, { status, ...extra });
      toast.success(`Ticket moved to ${TICKET_STATUS_LABELS[status] || status}.`);
      setResolveOpen(false);
      setReopenOpen(false);
      setResolutionNotes('');
      setReopenReason('');
      await loadAll();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Status update failed.'));
    } finally {
      setIsMutating(false);
    }
  }

  async function handleAssignSubmit(e) {
    e.preventDefault();
    if (!selectedAssigneeId) return;
    setIsMutating(true);
    try {
      await assignTicket(ticket.id, Number(selectedAssigneeId), assignNote.trim());
      toast.success('Technician assigned successfully.');
      setAssignOpen(false);
      setAssignNote('');
      await loadAll();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Assignment failed.'));
    } finally {
      setIsMutating(false);
    }
  }

  async function handlePriorityChange(nextPriority) {
    if (!nextPriority || nextPriority === ticket.priority) return;
    setIsMutating(true);
    try {
      await updateTicket(ticket.id, { priority: nextPriority });
      toast.success(`Priority updated to ${nextPriority}.`);
      await loadAll();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Could not update priority.'));
    } finally {
      setIsMutating(false);
    }
  }

  async function handleEditSubmit(e) {
    e.preventDefault();
    setIsMutating(true);
    try {
      const payload = isEmployee
        ? { title: editForm.title.trim(), description: editForm.description.trim() }
        : {
            title: editForm.title.trim(),
            description: editForm.description.trim(),
            category: editForm.category,
            priority: editForm.priority,
          };
      await updateTicket(ticket.id, payload);
      toast.success('Ticket details updated.');
      setEditOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Update failed.'));
    } finally {
      setIsMutating(false);
    }
  }

  async function handleCommentSubmit(e) {
    e.preventDefault();
    const trimmed = commentBody.trim();
    if (!trimmed) return;
    setIsPostingComment(true);
    try {
      await addTicketComment(ticket.id, {
        body: trimmed,
        isInternal: isEmployee ? false : isInternal,
      });
      setCommentBody('');
      toast.success(isInternal && !isEmployee ? 'Internal note added.' : 'Reply posted.');
      await loadAll();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Could not post comment.'));
    } finally {
      setIsPostingComment(false);
    }
  }

  if (isLoading) {
    return <LoadingSpinner label="Loading ticket..." />;
  }

  if (error || !ticket) {
    return (
      <div>
        <Link
          to="/tickets"
          className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to tickets
        </Link>
        <ErrorState title="Unable to open ticket" message={error || 'Ticket not found.'} onRetry={loadAll} />
      </div>
    );
  }

  const isAssignedTech = isTech && ticket.assignee?.id === user.id;
  const isOwner = ticket.requester?.id === user.id;
  const canEditDetails = isAdmin || (isEmployee && isOwner && ticket.status === TICKET_STATUSES.OPEN);
  const canChangePriority = isAdmin || (isAssignedTech && ticket.status !== TICKET_STATUSES.CLOSED);
  const canStartWork =
    (isAdmin || isAssignedTech) &&
    (ticket.status === TICKET_STATUSES.ASSIGNED || ticket.status === TICKET_STATUSES.REOPENED);
  const canResolve = (isAdmin || isAssignedTech) && ticket.status === TICKET_STATUSES.IN_PROGRESS;
  const canAssign =
    isAdmin && ticket.status !== TICKET_STATUSES.CLOSED && ticket.status !== TICKET_STATUSES.RESOLVED;
  const canClaim =
    isTech && ticket.status === TICKET_STATUSES.OPEN && ticket.assignee === null;
  const canClose =
    (ticket.status === TICKET_STATUSES.RESOLVED && (isAdmin || isOwner)) ||
    (ticket.status === TICKET_STATUSES.OPEN && (isAdmin || isOwner));
  const canReopen =
    (ticket.status === TICKET_STATUSES.RESOLVED && (isAdmin || isOwner)) ||
    (ticket.status === TICKET_STATUSES.CLOSED && (isAdmin || isOwner));
  const canUnassign = isAdmin && ticket.status === TICKET_STATUSES.ASSIGNED;
  const canPostComment = isAdmin || isAssignedTech || (isEmployee && isOwner);

  return (
    <div>
      <Link
        to="/tickets"
        className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to tickets
      </Link>

      {/* Ticket Header */}
      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-6 shadow-card">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800">
                {ticket.ticketNumber}
              </span>
              <StatusBadge
                variant={ticket.status}
                label={TICKET_STATUS_LABELS[ticket.status] || ticket.status}
                dot
              />
              <StatusBadge
                variant={ticket.priority}
                label={`${TICKET_PRIORITY_LABELS[ticket.priority] || ticket.priority} Priority`}
              />
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                {TICKET_CATEGORY_LABELS[ticket.category] || ticket.category}
              </span>
              {ticket.isOverdue ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-600/20">
                  <AlertTriangle className="h-3 w-3" />
                  SLA Overdue
                </span>
              ) : null}
            </div>

            <h1 className="mt-3 text-xl font-semibold tracking-tight text-slate-900">{ticket.title}</h1>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
              {ticket.description}
            </p>
          </div>

          {/* Role-aware actions */}
          <div className="flex flex-wrap items-center gap-2">
            {canClaim ? (
              <button
                type="button"
                disabled={isMutating}
                onClick={() => assignTicket(ticket.id, user.id, 'Claimed from queue').then(loadAll).catch((e) => toast.error(extractApiErrorMessage(e)))}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Claim Ticket
              </button>
            ) : null}

            {canAssign ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedAssigneeId(ticket.assignee?.id ? String(ticket.assignee.id) : '');
                  setAssignOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {ticket.assignee ? 'Reassign' : 'Assign'}
              </button>
            ) : null}

            {canStartWork ? (
              <button
                type="button"
                disabled={isMutating}
                onClick={() => handleStatusTransition(TICKET_STATUSES.IN_PROGRESS)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                <Play className="h-3.5 w-3.5" />
                Start Work
              </button>
            ) : null}

            {canResolve ? (
              <button
                type="button"
                onClick={() => {
                  setResolutionNotes(ticket.resolutionNotes || '');
                  setResolveOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Resolve
              </button>
            ) : null}

            {canClose ? (
              <button
                type="button"
                disabled={isMutating}
                onClick={() =>
                  handleStatusTransition(TICKET_STATUSES.CLOSED, {
                    reason: ticket.status === TICKET_STATUSES.OPEN ? 'Cancelled by user' : 'Resolution confirmed',
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-navy-700 disabled:opacity-60"
              >
                <XCircle className="h-3.5 w-3.5" />
                {ticket.status === TICKET_STATUSES.OPEN ? 'Cancel Ticket' : 'Confirm Close'}
              </button>
            ) : null}

            {canReopen ? (
              <button
                type="button"
                onClick={() => setReopenOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reopen
              </button>
            ) : null}

            {canUnassign ? (
              <button
                type="button"
                disabled={isMutating}
                onClick={() => handleStatusTransition(TICKET_STATUSES.OPEN, { reason: 'Returned to unassigned queue' })}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Unassign
              </button>
            ) : null}

            {canEditDetails ? (
              <button
                type="button"
                onClick={() => {
                  setEditForm({
                    title: ticket.title,
                    description: ticket.description,
                    category: ticket.category,
                    priority: ticket.priority,
                  });
                  setEditOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Main Content + Metadata Sidebar */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {ticket.resolutionNotes ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Resolution Notes
              </h2>
              <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-emerald-800">
                {ticket.resolutionNotes}
              </p>
            </div>
          ) : null}

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
            <div className="flex border-b border-slate-200 bg-slate-50/60 px-4">
              {[
                { key: 'comments', label: `Conversation (${comments.length})`, icon: MessageSquare },
                { key: 'history', label: `Activity Timeline (${history.length})`, icon: Clock },
                { key: 'attachments', label: `Attachments (${ticket.attachmentCount})`, icon: Paperclip },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-3 text-xs font-semibold transition ${
                      active
                        ? 'border-brand-600 text-brand-700'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="p-5">
              {activeTab === 'comments' ? (
                <div className="space-y-4">
                  {comments.length === 0 ? (
                    <p className="py-6 text-center text-sm text-slate-500">
                      No comments yet. Post a reply below to start the conversation.
                    </p>
                  ) : (
                    comments.map((c) => (
                      <div
                        key={c.id}
                        className={`rounded-xl border p-4 ${
                          c.isInternal
                            ? 'border-amber-200 bg-amber-50/60'
                            : 'border-slate-200 bg-slate-50/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-navy-800 text-[11px] font-semibold text-white">
                              {getInitials(c.author.fullName)}
                            </div>
                            <span className="text-sm font-semibold text-slate-900">{c.author.fullName}</span>
                            <StatusBadge
                              variant={c.author.roleCode}
                              label={ROLE_LABELS[c.author.roleCode] || c.author.roleCode}
                            />
                            {c.isInternal ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                                <Lock className="h-3 w-3" />
                                Internal Note
                              </span>
                            ) : null}
                          </div>
                          <span className="text-xs text-slate-500">{formatDateTime(c.createdAt)}</span>
                        </div>
                        <p className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                          {c.body}
                        </p>
                      </div>
                    ))
                  )}

                  {canPostComment ? (
                    <form onSubmit={handleCommentSubmit} className="mt-4 space-y-3 border-t border-slate-200 pt-4">
                      {!isEmployee ? (
                        <div className="flex items-center gap-4 text-xs">
                          <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
                            <input
                              type="radio"
                              name="commentVisibility"
                              checked={!isInternal}
                              onChange={() => setIsInternal(false)}
                            />
                            Public reply (visible to employee)
                          </label>
                          <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-amber-800">
                            <input
                              type="radio"
                              name="commentVisibility"
                              checked={isInternal}
                              onChange={() => setIsInternal(true)}
                            />
                            <Lock className="h-3 w-3" />
                            Internal note (IT staff only)
                          </label>
                        </div>
                      ) : null}

                      <textarea
                        rows={3}
                        required
                        maxLength={5000}
                        placeholder={
                          isInternal && !isEmployee
                            ? 'Add internal troubleshooting notes (hidden from employee)...'
                            : 'Write a reply...'
                        }
                        value={commentBody}
                        onChange={(e) => setCommentBody(e.target.value)}
                        className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 ${
                          isInternal && !isEmployee
                            ? 'border-amber-300 bg-amber-50/40 focus:border-amber-500'
                            : 'border-slate-300 bg-white focus:border-brand-500'
                        }`}
                      />
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={isPostingComment || !commentBody.trim()}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium text-white transition disabled:opacity-60 ${
                            isInternal && !isEmployee
                              ? 'bg-amber-600 hover:bg-amber-700'
                              : 'bg-brand-600 hover:bg-brand-700'
                          }`}
                        >
                          <Send className="h-4 w-4" />
                          {isPostingComment
                            ? 'Posting...'
                            : isInternal && !isEmployee
                              ? 'Add Internal Note'
                              : 'Post Reply'}
                        </button>
                      </div>
                    </form>
                  ) : null}
                </div>
              ) : null}

              {activeTab === 'history' ? (
                <ol className="relative space-y-4 border-l border-slate-200 pl-5">
                  {history.map((h) => (
                    <li key={h.id} className="relative">
                      <span
                        className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-brand-600"
                        aria-hidden="true"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-900">
                          {TICKET_ACTION_LABELS[h.action] || h.action}
                        </span>
                        <span className="text-slate-500">{formatDateTime(h.createdAt)}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">
                        by <span className="font-medium text-slate-800">{h.actor.fullName}</span>
                        {h.oldValue || h.newValue ? (
                          <span>
                            {' '}
                            — {h.oldValue ? `${h.oldValue} → ` : ''}
                            <strong className="text-slate-800">{h.newValue}</strong>
                          </span>
                        ) : null}
                      </p>
                      {h.note ? (
                        <p className="mt-1 rounded-md bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">
                          {h.note}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ol>
              ) : null}

              {activeTab === 'attachments' ? (
                <TicketAttachmentsTab
                  ticketId={ticket.id}
                  ticketStatus={ticket.status}
                  onCountChange={handleAttachmentCountChange}
                />
              ) : null}
            </div>
          </div>
        </div>

        {/* Metadata Sidebar */}
        <aside className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Ticket Details
            </h2>
            <dl className="mt-4 space-y-3.5 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Requester</dt>
                <dd className="mt-0.5 font-medium text-slate-900">{ticket.requester.fullName}</dd>
                <dd className="text-xs text-slate-500">
                  {ticket.requester.email} · {ticket.requester.employeeCode}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Assigned Technician</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {ticket.assignee ? ticket.assignee.fullName : <span className="italic text-slate-400">Unassigned</span>}
                </dd>
                {ticket.assignee ? (
                  <dd className="text-xs text-slate-500">{ticket.assignee.email}</dd>
                ) : null}
              </div>

              {canChangePriority ? (
                <div>
                  <dt className="mb-1 text-xs text-slate-500">Priority</dt>
                  <select
                    disabled={isMutating}
                    value={ticket.priority}
                    onChange={(e) => handlePriorityChange(e.target.value)}
                    aria-label="Change ticket priority"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-brand-500"
                  >
                    {TICKET_PRIORITY_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              {ticket.asset ? (
                <div>
                  <dt className="text-xs text-slate-500">Linked Asset</dt>
                  <dd className="mt-0.5 text-xs font-medium text-slate-900">
                    <span className="font-mono">{ticket.asset.assetTag}</span> — {ticket.asset.assetName}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              SLA &amp; Timestamps
            </h2>
            <dl className="mt-4 space-y-2.5 text-xs">
              <TimeRow label="SLA Due" value={formatDateTime(ticket.dueAt)} highlight={ticket.isOverdue} />
              <TimeRow label="Created" value={formatDateTime(ticket.createdAt)} />
              <TimeRow label="First Response" value={formatDateTime(ticket.firstRespondedAt)} />
              <TimeRow label="Last Updated" value={formatDateTime(ticket.updatedAt)} />
              <TimeRow label="Resolved" value={formatDateTime(ticket.resolvedAt)} />
              <TimeRow label="Closed" value={formatDateTime(ticket.closedAt)} />
              <TimeRow label="Reopened Count" value={String(ticket.reopenedCount)} />
            </dl>
          </div>
        </aside>
      </div>

      {/* Assign Modal */}
      <Modal
        isOpen={assignOpen}
        onClose={() => setAssignOpen(false)}
        title={`Assign ${ticket.ticketNumber}`}
        subtitle="Select an active technician or administrator."
        size="sm"
      >
        <form onSubmit={handleAssignSubmit} className="space-y-4">
          <div>
            <label htmlFor="assignee" className="mb-1.5 block text-xs font-medium text-slate-700">
              Assignee <span className="text-rose-500">*</span>
            </label>
            <select
              id="assignee"
              required
              value={selectedAssigneeId}
              onChange={(e) => setSelectedAssigneeId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-500"
            >
              <option value="">Select technician...</option>
              {technicians.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName} ({t.roleCode} · {t.activeTicketCount} active)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="assign-note" className="mb-1.5 block text-xs font-medium text-slate-700">
              Handover note (optional)
            </label>
            <textarea
              id="assign-note"
              rows={2}
              value={assignNote}
              onChange={(e) => setAssignNote(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-500"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAssignOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isMutating}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {isMutating ? 'Assigning...' : 'Assign Ticket'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Resolve Modal */}
      <Modal
        isOpen={resolveOpen}
        onClose={() => setResolveOpen(false)}
        title={`Resolve ${ticket.ticketNumber}`}
        subtitle="Document the root cause and fix applied before marking RESOLVED."
        size="md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleStatusTransition(TICKET_STATUSES.RESOLVED, { resolutionNotes: resolutionNotes.trim() });
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="resolution-notes" className="mb-1.5 block text-xs font-medium text-slate-700">
              Resolution notes <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="resolution-notes"
              required
              minLength={5}
              rows={4}
              value={resolutionNotes}
              onChange={(e) => setResolutionNotes(e.target.value)}
              placeholder="Explain what fixed the issue and any verification performed."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-500"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setResolveOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isMutating}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {isMutating ? 'Resolving...' : 'Mark Resolved'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reopen Modal */}
      <Modal
        isOpen={reopenOpen}
        onClose={() => setReopenOpen(false)}
        title={`Reopen ${ticket.ticketNumber}`}
        subtitle="Provide a clear reason explaining why this issue needs further work."
        size="md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleStatusTransition(TICKET_STATUSES.REOPENED, { reason: reopenReason.trim() });
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="reopen-reason" className="mb-1.5 block text-xs font-medium text-slate-700">
              Reason for reopening <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="reopen-reason"
              required
              minLength={5}
              rows={3}
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="Describe what is still failing or returned."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-500"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReopenOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isMutating}
              className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-60"
            >
              {isMutating ? 'Reopening...' : 'Reopen Ticket'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Modal */}
      <Modal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        title={`Edit ${ticket.ticketNumber}`}
        size="md"
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <div>
            <label htmlFor="edit-title" className="mb-1.5 block text-xs font-medium text-slate-700">
              Title <span className="text-rose-500">*</span>
            </label>
            <input
              id="edit-title"
              required
              minLength={5}
              maxLength={160}
              value={editForm.title}
              onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-500"
            />
          </div>
          {isAdmin ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-cat" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Category
                </label>
                <select
                  id="edit-cat"
                  value={editForm.category}
                  onChange={(e) => setEditForm((f) => ({ ...f, category: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-500"
                >
                  {TICKET_CATEGORY_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="edit-prio" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Priority
                </label>
                <select
                  id="edit-prio"
                  value={editForm.priority}
                  onChange={(e) => setEditForm((f) => ({ ...f, priority: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-500"
                >
                  {TICKET_PRIORITY_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : null}
          <div>
            <label htmlFor="edit-desc" className="mb-1.5 block text-xs font-medium text-slate-700">
              Description <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="edit-desc"
              required
              minLength={10}
              rows={5}
              value={editForm.description}
              onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-500"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isMutating}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {isMutating ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function TimeRow({ label, value, highlight = false }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-slate-500">{label}</dt>
      <dd className={`font-medium tabular-nums ${highlight ? 'text-rose-600' : 'text-slate-800'}`}>
        {value}
      </dd>
    </div>
  );
}
