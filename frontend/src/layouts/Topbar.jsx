import { Bell, LogOut, Menu, UserCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../hooks/useAuth';
import { useNotifications } from '../hooks/useNotifications';
import { ROLE_LABELS } from '../utils/constants';

export function Topbar({ onOpenMenu, onLogout }) {
  const { user } = useAuth();
  const { unreadCount } = useNotifications();
  const displayUnread = unreadCount > 99 ? '99+' : String(unreadCount);

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Open navigation menu"
          className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="hidden items-center gap-2 sm:flex">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            IT Service Desk
          </span>
          <span className="text-slate-300">/</span>
          <span className="text-sm font-semibold text-slate-800">
            {ROLE_LABELS[user?.roleCode] || 'Workspace'} Portal
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {user?.roleCode ? (
          <StatusBadge variant={user.roleCode} label={ROLE_LABELS[user.roleCode] || user.roleCode} />
        ) : null}

        <Link
          to="/notifications"
          aria-label={
            unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'
          }
          title="Notifications"
          className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
        >
          <Bell className="h-4 w-4" aria-hidden="true" />
          {unreadCount > 0 ? (
            <span
              data-testid="topbar-unread-badge"
              className="absolute -right-1.5 -top-1.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 py-0.5 text-[10px] font-bold leading-none text-white ring-2 ring-white tabular-nums"
            >
              {displayUnread}
            </span>
          ) : null}
        </Link>

        <Link
          to="/profile"
          className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 sm:inline-flex"
        >
          <UserCircle2 className="h-4 w-4 text-slate-500" aria-hidden="true" />
          <span className="max-w-[140px] truncate">{user?.fullName}</span>
        </Link>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Sign out</span>
        </button>
      </div>
    </header>
  );
}
