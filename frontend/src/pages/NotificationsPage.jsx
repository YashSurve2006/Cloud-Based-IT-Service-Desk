import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  HardDrive,
  ShieldAlert,
  Ticket,
  Trash2,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { PageHeader } from '../components/PageHeader';
import { useAuth } from '../hooks/useAuth';
import { useNotifications } from '../hooks/useNotifications';
import { useToast } from '../hooks/useToast';
import {
  deleteNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notificationService';
import { ROLES } from '../utils/constants';
import { extractApiErrorMessage, formatRelativeTime } from '../utils/formatters';

function getNotificationIcon(type) {
  if (type.startsWith('SLA_')) return { icon: AlertTriangle, cls: 'bg-rose-50 text-rose-600' };
  if (type.startsWith('CRITICAL_') || type.startsWith('INCIDENT_')) {
    return { icon: ShieldAlert, cls: 'bg-orange-50 text-orange-600' };
  }
  if (type.startsWith('ASSET_')) return { icon: HardDrive, cls: 'bg-emerald-50 text-emerald-600' };
  return { icon: Ticket, cls: 'bg-brand-50 text-brand-600' };
}

function resolveTargetRoute(item, roleCode) {
  if (item.entityType === 'TICKET' && item.entityId) return `/tickets/${item.entityId}`;
  if (item.entityType === 'INCIDENT' && item.entityId) {
    return roleCode === ROLES.EMPLOYEE ? null : `/incidents/${item.entityId}`;
  }
  if (item.entityType === 'ASSET') {
    return roleCode === ROLES.EMPLOYEE ? '/my-assets' : '/assets';
  }
  return null;
}

export function NotificationsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { unreadCount, setUnreadCount } = useNotifications();
  const navigate = useNavigate();

  const [filter, setFilter] = useState('all'); // all | unread | read
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, totalItems: 0, totalPages: 1, unreadCount: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const isRead = filter === 'unread' ? false : filter === 'read' ? true : undefined;
      const result = await listNotifications({ page, limit: 20, isRead });
      setItems(result.notifications);
      setMeta(result.meta);
      setUnreadCount(result.meta.unreadCount);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Unable to load notifications.'));
    } finally {
      setIsLoading(false);
    }
  }, [filter, page, setUnreadCount]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleMarkRead(item) {
    setBusyId(item.id);
    try {
      const res = await markNotificationRead(item.id);
      setUnreadCount(res.unreadCount);
      await load();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Could not mark notification as read.'));
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkAllRead() {
    setBusyId('all');
    try {
      const res = await markAllNotificationsRead();
      setUnreadCount(0);
      toast.success(`Marked ${res.updatedCount} notification(s) as read.`);
      await load();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Could not mark all notifications as read.'));
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(item) {
    setBusyId(item.id);
    try {
      const res = await deleteNotification(item.id);
      setUnreadCount(res.unreadCount);
      toast.info('Notification deleted.');
      await load();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Could not delete notification.'));
    } finally {
      setBusyId(null);
    }
  }

  async function handleOpen(item) {
    const target = resolveTargetRoute(item, user?.roleCode);
    if (!item.isRead) {
      try {
        const res = await markNotificationRead(item.id);
        setUnreadCount(res.unreadCount);
      } catch {
        // Still allow navigation
      }
    }
    if (target) {
      navigate(target);
    } else if (!item.isRead) {
      load();
    }
  }

  return (
    <div>
      <PageHeader
        title="Notifications Inbox"
        description="Real-time alerts for tickets, asset assignments, incidents, and SLA deadlines."
        badge={
          <span className="rounded-full bg-brand-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-brand-700 tabular-nums">
            {unreadCount} unread
          </span>
        }
        actions={
          <button
            type="button"
            disabled={unreadCount === 0 || busyId === 'all'}
            onClick={handleMarkAllRead}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <CheckCheck className="h-4 w-4 text-brand-600" />
            Mark all as read
          </button>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Notification filters">
        {[
          { key: 'all', label: 'All' },
          { key: 'unread', label: 'Unread' },
          { key: 'read', label: 'Read' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={filter === tab.key}
            onClick={() => {
              setFilter(tab.key);
              setPage(1);
            }}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              filter === tab.key
                ? 'bg-navy-800 text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <LoadingSpinner label="Loading notifications..." />
      ) : error ? (
        <ErrorState title="Could not load notifications" message={error} onRetry={load} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={filter === 'unread' ? 'All caught up!' : 'No notifications yet'}
          description={
            filter === 'unread'
              ? 'You have no unread alerts.'
              : 'Updates about your tickets, assets, and incidents will appear here.'
          }
        />
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => {
            const { icon: Icon, cls } = getNotificationIcon(item.type);
            const targetRoute = resolveTargetRoute(item, user?.roleCode);
            return (
              <article
                key={item.id}
                className={`flex flex-col gap-3 rounded-xl border p-4 shadow-card transition sm:flex-row sm:items-start sm:justify-between ${
                  item.isRead
                    ? 'border-slate-200 bg-white'
                    : 'border-brand-200 bg-brand-50/40'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${cls}`}>
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {!item.isRead ? (
                        <span className="h-2 w-2 rounded-full bg-brand-600" aria-label="Unread" />
                      ) : null}
                      {targetRoute ? (
                        <button
                          type="button"
                          onClick={() => handleOpen(item)}
                          className="text-left text-sm font-semibold text-slate-900 hover:text-brand-700 hover:underline"
                        >
                          {item.title}
                        </button>
                      ) : (
                        <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
                      )}
                      {item.snsDelivered ? (
                        <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 ring-1 ring-emerald-600/20">
                          SNS Published
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{item.message}</p>
                    <p className="mt-1.5 text-[11px] text-slate-400">
                      {formatRelativeTime(item.createdAt)} · <span className="font-mono">{item.type}</span>
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {!item.isRead ? (
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleMarkRead(item)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Mark read
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => handleDelete(item)}
                    aria-label={`Delete notification ${item.title}`}
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </article>
            );
          })}

          {meta.totalPages > 1 ? (
            <div className="flex items-center justify-between pt-3 text-xs text-slate-600">
              <span>
                Page {meta.page} of {meta.totalPages} ({meta.totalItems} total)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={meta.page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={meta.page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
