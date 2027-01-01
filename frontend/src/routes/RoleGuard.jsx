import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export function RoleGuard({ allowedRoles }) {
  const { user } = useAuth();

  if (!user || !allowedRoles.includes(user.roleCode)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <Outlet />;
}
