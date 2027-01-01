import { Navigate, Route, Routes } from 'react-router-dom';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useAuth } from '../hooks/useAuth';
import { AppShell } from '../layouts/AppShell';
import { ActivityLogsPage } from '../pages/ActivityLogsPage';
import { AdminDashboardPage } from '../pages/AdminDashboardPage';
import { AssetDetailPage } from '../pages/AssetDetailPage';
import { AssetsPage } from '../pages/AssetsPage';
import { CreateTicketPage } from '../pages/CreateTicketPage';
import { DirectoryIntegrationsPage } from '../pages/DirectoryIntegrationsPage';
import { EmployeeDashboardPage } from '../pages/EmployeeDashboardPage';
import { EmployeeDirectoryPage } from '../pages/EmployeeDirectoryPage';
import { EmployeeProfilePage } from '../pages/EmployeeProfilePage';
import { ForcePasswordChangePage } from '../pages/ForcePasswordChangePage';
import { IncidentDetailPage } from '../pages/IncidentDetailPage';
import { IncidentsPage } from '../pages/IncidentsPage';
import { LoginPage } from '../pages/LoginPage';
import { M365LicensesPage } from '../pages/M365LicensesPage';
import { MyAssetsPage } from '../pages/MyAssetsPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { NotificationsPage } from '../pages/NotificationsPage';
import { PasswordResetCenterPage } from '../pages/PasswordResetCenterPage';
import { ProfilePage } from '../pages/ProfilePage';
import { SoftwareInventoryPage } from '../pages/SoftwareInventoryPage';
import { SystemSettingsPage } from '../pages/SystemSettingsPage';
import { TechnicianDashboardPage } from '../pages/TechnicianDashboardPage';
import { TicketDetailPage } from '../pages/TicketDetailPage';
import { TicketsPage } from '../pages/TicketsPage';
import { UnauthorizedPage } from '../pages/UnauthorizedPage';
import { UsersPage } from '../pages/UsersPage';
import { ROLE_HOME_PATHS, ROLES } from '../utils/constants';
import { ProtectedRoute } from './ProtectedRoute';
import { RoleGuard } from './RoleGuard';

function HomeRedirect() {
  const { isAuthenticated, isInitializing, user } = useAuth();

  if (isInitializing) {
    return <LoadingSpinner fullScreen label="Loading workspace..." />;
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  if (user?.mustChangePassword) {
    return <Navigate to="/change-password" replace />;
  }
  return <Navigate to={ROLE_HOME_PATHS[user?.roleCode] || '/login'} replace />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute allowPasswordChangePending />}>
        <Route path="/change-password" element={<ForcePasswordChangePage />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route element={<RoleGuard allowedRoles={[ROLES.ADMIN]} />}>
            <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
            <Route path="/admin/users" element={<UsersPage />} />
            <Route path="/admin/activity-logs" element={<ActivityLogsPage />} />
            <Route path="/admin/settings" element={<SystemSettingsPage />} />
          </Route>

          <Route element={<RoleGuard allowedRoles={[ROLES.TECHNICIAN]} />}>
            <Route path="/technician/dashboard" element={<TechnicianDashboardPage />} />
          </Route>

          <Route element={<RoleGuard allowedRoles={[ROLES.EMPLOYEE]} />}>
            <Route path="/employee/dashboard" element={<EmployeeDashboardPage />} />
          </Route>

          <Route element={<RoleGuard allowedRoles={[ROLES.EMPLOYEE, ROLES.ADMIN]} />}>
            <Route path="/tickets/new" element={<CreateTicketPage />} />
          </Route>

          <Route element={<RoleGuard allowedRoles={[ROLES.ADMIN, ROLES.TECHNICIAN]} />}>
            <Route path="/assets" element={<AssetsPage />} />
            <Route path="/directory" element={<EmployeeDirectoryPage />} />
            <Route path="/directory/password-resets" element={<PasswordResetCenterPage />} />
            <Route path="/directory/integrations" element={<DirectoryIntegrationsPage />} />
            <Route path="/software" element={<SoftwareInventoryPage />} />
            <Route path="/m365-licenses" element={<M365LicensesPage />} />
            <Route path="/incidents" element={<IncidentsPage />} />
            <Route path="/incidents/:id" element={<IncidentDetailPage />} />
          </Route>

          <Route path="/assets/:id" element={<AssetDetailPage />} />
          <Route path="/directory/employees/:userId" element={<EmployeeProfilePage />} />
          <Route path="/my-assets" element={<MyAssetsPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/tickets" element={<TicketsPage />} />
          <Route path="/tickets/:id" element={<TicketDetailPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/unauthorized" element={<UnauthorizedPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
