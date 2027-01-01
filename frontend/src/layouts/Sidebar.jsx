import { Cloud, LogOut, X } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { ROLE_LABELS } from '../utils/constants';
import { getInitials } from '../utils/formatters';
import { ROLE_NAVIGATION } from './navigationConfig';

export function Sidebar({ isOpen, onClose, onLogout }) {
  const { user } = useAuth();
  const location = useLocation();
  const navConfig = ROLE_NAVIGATION[user?.roleCode] || { label: 'Portal', active: [], upcoming: [] };

  function isNavItemActive(item) {
    const [itemPath, itemSearch] = item.to.split('?');
    if (itemSearch) {
      return location.pathname === itemPath && location.search === `?${itemSearch}`;
    }
    if (item.end) {
      return location.pathname === itemPath && !location.search;
    }
    return location.pathname === itemPath || location.pathname.startsWith(`${itemPath}/`);
  }

  const content = (
    <div className="flex h-full flex-col bg-navy-900 text-slate-200">
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white shadow-sm">
            <Cloud className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div className="leading-tight">
            <span className="block text-sm font-semibold tracking-tight text-white">CloudDesk</span>
            <span className="block text-[11px] font-medium text-slate-400">{navConfig.label}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation menu"
          className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Main navigation">
        <div className="space-y-1">
          <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
            Active Workspace
          </p>
          {navConfig.active.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onClose}
                className={() =>
                  `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isNavItemActive(item)
                      ? 'bg-brand-600 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>

        {navConfig.upcoming.length > 0 ? (
          <div className="mt-7 space-y-1">
            <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
              Roadmap Modules
            </p>
            {navConfig.upcoming.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="flex cursor-default items-center justify-between rounded-lg px-3 py-2 text-sm text-slate-500"
                  aria-disabled="true"
                  title={`${item.label} — scheduled for ${item.phase}`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4 w-4 shrink-0 opacity-70" aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                    {item.phase}
                  </span>
                </div>
              );
            })}
          </div>
        ) : null}
      </nav>

      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-3 rounded-lg bg-white/5 px-3 py-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600/20 text-xs font-semibold text-brand-100 ring-1 ring-brand-500/30">
            {getInitials(user?.fullName)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{user?.fullName}</p>
            <p className="truncate text-[11px] text-slate-400">
              {ROLE_LABELS[user?.roleCode] || user?.roleCode}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-64 shrink-0 lg:block">{content}</aside>

      {isOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-navy-950/60 backdrop-blur-[1px]"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw]">{content}</aside>
        </div>
      ) : null}
    </>
  );
}
