import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { NotificationProvider } from '../context/NotificationContext';
import { ToastProvider } from '../context/ToastContext';
import { AppRoutes } from '../routes/AppRoutes';
import * as assetService from '../services/assetService';
import * as authService from '../services/authService';
import * as dashboardService from '../services/dashboardService';
import * as incidentService from '../services/incidentService';
import * as notificationService from '../services/notificationService';
import * as ticketService from '../services/ticketService';
import * as userService from '../services/userService';

vi.mock('../services/assetService');
vi.mock('../services/authService');
vi.mock('../services/dashboardService');
vi.mock('../services/incidentService');
vi.mock('../services/notificationService');
vi.mock('../services/ticketService');
vi.mock('../services/userService');

function renderApp(initialEntries = ['/']) {
  return render(
    <ToastProvider>
      <AuthProvider>
        <NotificationProvider>
          <MemoryRouter initialEntries={initialEntries}>
            <AppRoutes />
          </MemoryRouter>
        </NotificationProvider>
      </AuthProvider>
    </ToastProvider>
  );
}

const ADMIN_USER = {
  id: 1,
  employeeCode: 'ADM-0001',
  fullName: 'Alice Admin',
  email: 'admin@example.com',
  roleCode: 'ADMIN',
  roleName: 'Administrator',
  department: 'IT Operations',
  isActive: true,
  mustChangePassword: false,
};

const TECH_USER = {
  id: 2,
  employeeCode: 'TECH-0001',
  fullName: 'Tom Tech',
  email: 'tech@example.com',
  roleCode: 'TECHNICIAN',
  roleName: 'Technician',
  department: 'IT Support',
  isActive: true,
  mustChangePassword: false,
};

const EMPLOYEE_USER = {
  id: 3,
  employeeCode: 'EMP-0001',
  fullName: 'Eve Employee',
  email: 'emp@example.com',
  roleCode: 'EMPLOYEE',
  roleName: 'Employee',
  department: 'Finance',
  isActive: true,
  mustChangePassword: false,
};

describe('Frontend Authentication & RBAC Routing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dashboardService.getAdminDashboard.mockResolvedValue({
      windowDays: 30,
      kpis: {
        tickets: { total: 4, open: 1, assigned: 1, inProgress: 1, resolved: 1, closed: 0, reopened: 0, unassigned: 1, overdue: 0, slaMeasured: 1, slaMet: 1, slaCompliancePct: 100 },
        assets: { total: 2, available: 1, assigned: 1, inMaintenance: 0, retired: 0, lost: 0, warrantyExpiring30: 0 },
        incidents: { total: 0, active: 0, criticalActive: 0, critical: 0, high: 0, resolved: 0 },
        users: { total: 3, active: 3, technicians: 1, employees: 1 },
      },
      charts: {
        ticketTrend: [],
        ticketsByCategory: [],
        ticketsByPriority: [],
        assetsByStatus: [],
        incidentsBySeverity: [],
        technicianWorkload: [],
      },
      recentActivity: [],
    });
    dashboardService.getTechnicianDashboard.mockResolvedValue({
      windowDays: 14,
      kpis: { totalAssigned: 1, assignedPending: 0, inProgress: 1, reopened: 0, overdue: 0, resolvedLast30Days: 0, openQueueCount: 0, activeIncidents: 0, criticalActiveIncidents: 0, assetsDirectoryCount: 2 },
      charts: { workloadTrend: [], activeByPriority: [] },
      dueSoonTickets: [],
      activeIncidents: [],
    });
    dashboardService.getEmployeeDashboard.mockResolvedValue({
      kpis: { totalTickets: 1, openTickets: 1, activeTickets: 0, awaitingConfirmation: 0, closedTickets: 0, assignedAssetsCount: 0 },
      charts: { ticketsByStatus: [] },
      recentTickets: [],
      assignedAssets: [],
    });
    assetService.listAssets.mockResolvedValue({ assets: [], meta: { page: 1, limit: 1, totalItems: 0, totalPages: 1 } });
    notificationService.getUnreadCount.mockResolvedValue(0);
    assetService.listMyAssets.mockResolvedValue([]);
    incidentService.listIncidents.mockResolvedValue({ incidents: [], meta: { page: 1, limit: 1, totalItems: 0, totalPages: 1 } });
    ticketService.listTickets.mockResolvedValue({
      tickets: [],
      permissions: { canSelfAssign: true },
      meta: { page: 1, limit: 1, totalItems: 0, totalPages: 1 },
    });
    userService.listUsers.mockResolvedValue({
      users: [ADMIN_USER],
      meta: { page: 1, limit: 10, totalItems: 1, totalPages: 1 },
    });
  });

  it('redirects unauthenticated users from protected route to login', async () => {
    authService.refreshSession.mockRejectedValue(new Error('No session'));
    renderApp(['/admin/dashboard']);

    expect(await screen.findByText(/Sign in to your account/i)).toBeInTheDocument();
  });

  it('shows API error message on invalid login credentials', async () => {
    authService.refreshSession.mockRejectedValue(new Error('No session'));
    authService.login.mockRejectedValue({
      response: { data: { error: { message: 'Invalid email or password.' } } },
    });

    const user = userEvent.setup();
    renderApp(['/login']);

    await screen.findByText(/Sign in to your account/i);
    await user.type(screen.getByLabelText(/Email address/i), 'wrong@example.com');
    await user.type(screen.getByLabelText(/^Password$/i), 'BadPassword123!');
    await user.click(screen.getByRole('button', { name: /Sign in/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.');
  });

  it('logs in ADMIN and displays Admin Console navigation', async () => {
    authService.refreshSession.mockRejectedValue(new Error('No session'));
    authService.login.mockResolvedValue({ accessToken: 'mem-token', user: ADMIN_USER });

    const user = userEvent.setup();
    renderApp(['/login']);

    await screen.findByText(/Sign in to your account/i);
    await user.type(screen.getByLabelText(/Email address/i), 'admin@example.com');
    await user.type(screen.getByLabelText(/^Password$/i), 'ValidPass@123!');
    await user.click(screen.getByRole('button', { name: /Sign in/i }));

    expect(await screen.findByText(/Operations Overview/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Users & Technicians/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Activity Logs/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^System Settings$/i })).toBeInTheDocument();
  });

  it('blocks EMPLOYEE from /admin/users and renders Access Denied', async () => {
    authService.refreshSession.mockResolvedValue({ accessToken: 'mem-token', user: EMPLOYEE_USER });
    renderApp(['/admin/users']);

    expect(await screen.findByText(/Access Denied \(403\)/i)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Users & Technicians/i })).not.toBeInTheDocument();
  });

  it('renders Technician Workbench navigation for TECHNICIAN', async () => {
    authService.refreshSession.mockResolvedValue({ accessToken: 'mem-token', user: TECH_USER });
    renderApp(['/technician/dashboard']);

    expect(await screen.findByRole('heading', { name: /Technician Workbench/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Users & Technicians/i })).not.toBeInTheDocument();
  });

  it('redirects user with mustChangePassword flag to forced password update screen', async () => {
    authService.refreshSession.mockResolvedValue({
      accessToken: 'mem-token',
      user: { ...EMPLOYEE_USER, mustChangePassword: true },
    });
    renderApp(['/employee/dashboard']);

    await waitFor(() => {
      expect(screen.getByText(/Update your password/i)).toBeInTheDocument();
    });
  });
});
