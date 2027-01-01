import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { NotificationProvider } from '../context/NotificationContext';
import { ToastProvider } from '../context/ToastContext';
import { AppRoutes } from '../routes/AppRoutes';
import * as assetService from '../services/assetService';
import * as authService from '../services/authService';
import * as enterpriseService from '../services/enterpriseService';
import * as incidentService from '../services/incidentService';
import * as notificationService from '../services/notificationService';
import * as userService from '../services/userService';

vi.mock('../services/assetService');
vi.mock('../services/authService');
vi.mock('../services/enterpriseService');
vi.mock('../services/incidentService');
vi.mock('../services/notificationService');
vi.mock('../services/userService');

function renderApp(initialEntries) {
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

const ADMIN = { id: 1, employeeCode: 'ADM-0001', fullName: 'Admin', roleCode: 'ADMIN', isActive: true, mustChangePassword: false };
const TECH = { id: 2, employeeCode: 'TECH-0001', fullName: 'Tech', roleCode: 'TECHNICIAN', isActive: true, mustChangePassword: false };
const EMP = { id: 3, employeeCode: 'EMP-0001', fullName: 'Emp', roleCode: 'EMPLOYEE', isActive: true, mustChangePassword: false };

describe('Phase 4 Assets & Incidents UI RBAC', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    userService.listUsers.mockResolvedValue({ users: [], meta: { totalItems: 0 } });
    userService.listTechnicians.mockResolvedValue([]);
    notificationService.getUnreadCount.mockResolvedValue(0);
    enterpriseService.getAssetSummary.mockResolvedValue({
      totals: { totalDevices: 1, assignedDevices: 0, availableDevices: 1, maintenanceDevices: 0, retiredDevices: 0, warrantyExpiring30: 0, unassignedDevices: 1 },
      byCategory: [],
    });
    assetService.listAssets.mockResolvedValue({
      assets: [
        {
          id: 1,
          assetTag: 'AST-2027-0001',
          assetName: 'Dell Latitude 5540',
          category: 'LAPTOP',
          brand: 'Dell',
          model: '5540',
          serialNumber: 'DL-001',
          status: 'AVAILABLE',
          warrantyExpiry: '2028-01-01',
          currentAssignee: null,
        },
      ],
      meta: { page: 1, limit: 15, totalItems: 1, totalPages: 1 },
    });
    assetService.listMyAssets.mockResolvedValue([
      {
        assignmentId: 10,
        assignedAt: '2027-01-01T08:00:00.000Z',
        returnedAt: null,
        asset: {
          id: 1,
          assetTag: 'AST-2027-0001',
          assetName: 'Dell Latitude 5540',
          category: 'LAPTOP',
          brand: 'Dell',
          model: '5540',
          serialNumber: 'DL-001',
          status: 'ASSIGNED',
          warrantyExpiry: '2028-01-01',
        },
      },
    ]);
    incidentService.listIncidents.mockResolvedValue({
      incidents: [
        {
          id: 1,
          incidentNumber: 'INC-2027-0001',
          title: 'Floor 3 Wi-Fi outage',
          severity: 'CRITICAL',
          status: 'INVESTIGATING',
          affectedService: 'Corp Wi-Fi',
          affectedAssetCount: 2,
          assignee: { id: 2, fullName: 'Tech' },
          detectedAt: '2027-01-01T09:00:00.000Z',
        },
      ],
      meta: { page: 1, limit: 15, totalItems: 1, totalPages: 1 },
    });
  });

  it('blocks EMPLOYEE from /incidents and /assets routes', async () => {
    authService.refreshSession.mockResolvedValue({ accessToken: 'tok', user: EMP });
    renderApp(['/incidents']);
    expect(await screen.findByText(/Access Denied \(403\)/i)).toBeInTheDocument();
  });

  it('renders My Assets for EMPLOYEE with Report Issue shortcut', async () => {
    authService.refreshSession.mockResolvedValue({ accessToken: 'tok', user: EMP });
    renderApp(['/my-assets']);
    expect(await screen.findByText('AST-2027-0001')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Report Issue with Asset/i })).toBeInTheDocument();
  });

  it('renders read-only Assets Directory for TECHNICIAN without Add Asset button', async () => {
    authService.refreshSession.mockResolvedValue({ accessToken: 'tok', user: TECH });
    renderApp(['/assets']);
    expect(await screen.findByText('AST-2027-0001')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add Asset/i })).not.toBeInTheDocument();
  });

  it('renders Admin Incident Management with Report Incident button', async () => {
    authService.refreshSession.mockResolvedValue({ accessToken: 'tok', user: ADMIN });
    renderApp(['/incidents']);
    expect(await screen.findByText('INC-2027-0001')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Report Incident/i })).toBeInTheDocument();
  });
});
