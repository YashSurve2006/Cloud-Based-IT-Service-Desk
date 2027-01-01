import { ShieldOff } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { ROLE_HOME_PATHS } from '../utils/constants';

export function UnauthorizedPage() {
  const { user } = useAuth();
  const home = ROLE_HOME_PATHS[user?.roleCode] || '/login';

  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center shadow-card">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600">
        <ShieldOff className="h-6 w-6" aria-hidden="true" />
      </div>
      <h1 className="text-xl font-semibold text-slate-900">Access Denied (403)</h1>
      <p className="mt-2 max-w-md text-sm text-slate-600">
        Your current role does not have permission to view this page. All access controls are enforced on the server.
      </p>
      <Link
        to={home}
        className="mt-6 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-700"
      >
        Return to my dashboard
      </Link>
    </div>
  );
}
