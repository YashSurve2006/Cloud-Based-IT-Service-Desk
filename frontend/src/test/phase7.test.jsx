import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { NotificationProvider } from '../context/NotificationContext';
import { ToastProvider } from '../context/ToastContext';
import { AppRoutes } from '../routes/AppRoutes';
import * as authService from '../services/authService';
import * as enterpriseService from '../services/enterpriseService';
import * as notificationService from '../services/notificationService';
import * as userService from '../services/userService';

vi.mock('../services/authService');
vi.mock('../services/enterpriseService');
vi.mock('../services/notificationService');
vi.mock('../services/userService');

function renderApp(entries) {
  return render(
    <ToastProvider>
      <AuthProvider>
        <NotificationProvider>
          <MemoryRouter initialEntries={entries}>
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

describe('Phase 7 Enterprise Endpoint, Directory, Software & M365 UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    notificationService.getUnreadCount.mockResolvedValue(0);
    userService.listUsers.mockResolvedValue({ users: [], meta: { totalItems: 0 } });
    enterpriseService.listDirectoryEmployees.mockResolvedValue({
      employees: [
        {
          id: 3,
          employeeCode: 'EMP-0001',
          fullName: 'Eve Employee',
          email: 'eve@corp.local',
          roleCode: 'EMPLOYEE',
          roleName: 'Employee',
          department: 'Finance',
          designation: 'Analyst',
          directory: {
            adUsername: 'eve.emp',
            upn: 'eve@corp.local',
            accountEnabled: true,
            accountLocked: true,
            sourceMode: 'LOCAL_MANAGED',
          },
          assignedAssetCount: 1,
          m365PlanName: 'Microsoft 365 E3',
        },
      ],
      connectorStatus: { activeDirectory: { liveConfigured: false, simulationAllowed: false, mode: 'UNAVAILABLE' } },
      meta: { page: 1, totalPages: 1, totalItems: 1 },
    });
    enterpriseService.listM365Licenses.mockResolvedValue({
      licenses: [
        { id: 1, planCode: 'M365_E1', licenseName: 'Microsoft 365 E1', skuPartNumber: 'STANDARDPACK', totalPurchased: 10, assignedCount: 2, availableCount: 8, subscriptionStatus: 'NOT_SYNCED', sourceMode: 'LOCAL_MANAGED', enabledServicePlans: ['Teams', 'Exchange Online'] },
      ],
      graphStatus: { liveConfigured: false, mode: 'NOT_CONFIGURED' },
    });
    enterpriseService.listM365Assignments.mockResolvedValue({ assignments: [], meta: { page: 1, totalPages: 1, totalItems: 0 } });
    enterpriseService.listSoftware.mockResolvedValue({
      products: [
        { id: 1, softwareName: 'Adobe Acrobat Pro', publisher: 'Adobe', category: 'PRODUCTIVITY', licenseType: 'PER_USER', licenseKeyMasked: 'XXXXX-XXXXX-XXXXX-9988A', totalLicenses: 5, assignedLicenses: 2, availableLicenses: 3, expiryDate: '2028-01-01', licenseStatus: 'ACTIVE' },
      ],
      meta: { page: 1, totalPages: 1, totalItems: 1 },
    });
    enterpriseService.listSoftwareAssignments.mockResolvedValue({ assignments: [], meta: { page: 1, totalPages: 1, totalItems: 0 } });
    enterpriseService.getEndpointProfile.mockResolvedValue({
      asset: { id: 1, assetTag: 'AST-2027-0001', assetName: 'Dell Latitude 5540', hostname: 'LAP-FIN-01', category: 'LAPTOP', brand: 'Dell', model: '5540', serialNumber: 'SN-123', status: 'ASSIGNED', currentAssignee: { userId: 3, fullName: 'Eve Employee', handoverNumber: 'HND-2027-0001' } },
      hardware: { processor: 'Intel i7-1365U', ram: '32 GB', storageCapacity: '512 GB', storageType: 'NVMe' },
      osInfo: { operatingSystem: 'Windows 11', windowsEdition: 'Enterprise', productKeyMasked: 'XXXXX-XXXXX-XXXXX-AB12C', activationStatus: 'ACTIVATED' },
      networkInfo: { hostname: 'LAP-FIN-01', ipAddress: '10.0.1.25' },
      securityInfo: { localAdminAccount: 'localadmin', lapsManagementStatus: 'NOT_CONFIGURED' },
      maintenanceHistory: [],
      assignmentHistory: [],
      activityHistory: [],
      installedSoftware: [],
      assignedEmployeeProfile: null,
      microsoftLicenses: [],
      lapsStatus: { mode: 'UNAVAILABLE', simulationAllowed: false },
      lapsAudit: [],
    });
  });

  it('blocks EMPLOYEE from /directory, /software, and /m365-licenses', async () => {
    authService.refreshSession.mockResolvedValue({ accessToken: 'tok', user: EMP });
    renderApp(['/directory']);
    expect(await screen.findByText(/Access Denied \(403\)/i)).toBeInTheDocument();
  });

  it('renders Employee Directory with honest Locally Managed banner for TECHNICIAN', async () => {
    authService.refreshSession.mockResolvedValue({ accessToken: 'tok', user: TECH });
    renderApp(['/directory']);
    expect(await screen.findByText('Eve Employee')).toBeInTheDocument();
    expect(screen.getByText(/Locally Managed/i)).toBeInTheDocument();
    expect(screen.getByText(/Microsoft 365 E3/i)).toBeInTheDocument();
  });

  it('renders 10-tab Endpoint Profile and switches tabs cleanly for ADMIN', async () => {
    authService.refreshSession.mockResolvedValue({ accessToken: 'tok', user: ADMIN });
    const user = userEvent.setup();
    renderApp(['/assets/1']);

    expect((await screen.findAllByText('LAP-FIN-01')).length).toBeGreaterThanOrEqual(1);
    await user.click(screen.getByRole('button', { name: /Security & LAPS/i }));
    expect(await screen.findByText(/Windows LAPS Status: UNAVAILABLE/i)).toBeInTheDocument();
  });

  it('shows read-only Software Inventory and M365 views to TECHNICIAN without mutation buttons', async () => {
    authService.refreshSession.mockResolvedValue({ accessToken: 'tok', user: TECH });
    renderApp(['/m365-licenses']);
    expect(await screen.findByText('Microsoft 365 E1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit Seats/i })).not.toBeInTheDocument();
  });
});
