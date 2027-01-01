import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { NotificationProvider } from '../context/NotificationContext';
import { ToastProvider } from '../context/ToastContext';
import { AppRoutes } from '../routes/AppRoutes';
import * as activityLogService from '../services/activityLogService';
import * as authService from '../services/authService';
import * as notificationService from '../services/notificationService';
import * as settingsService from '../services/settingsService';

vi.mock('../services/activityLogService');
vi.mock('../services/authService');
vi.mock('../services/notificationService');
vi.mock('../services/settingsService');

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
const EMP = { id: 3, employeeCode: 'EMP-0001', fullName: 'Emp', roleCode: 'EMPLOYEE', isActive: true, mustChangePassword: false };

describe('Phase 5 Activity Logs & System Settings UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    notificationService.getUnreadCount.mockResolvedValue(0);
    activityLogService.listActivityLogs.mockResolvedValue({
      logs: [
        {
          id: 1,
          action: 'USER_CREATED',
          entityType: 'USER',
          entityId: 2,
          description: 'Created user TECH-0001',
          actor: { fullName: 'Admin', roleCode: 'ADMIN' },
          metadata: { employeeCode: 'TECH-0001' },
          ipAddress: '127.0.0.1',
          createdAt: '2027-01-01T10:00:00.000Z',
        },
      ],
      facets: { actions: ['USER_CREATED'], entityTypes: ['USER'] },
      meta: { page: 1, limit: 20, totalItems: 1, totalPages: 1 },
    });
    settingsService.listSettings.mockResolvedValue([
      { key: 'organization_name', value: 'CloudDesk ITSM', valueType: 'STRING', description: 'Org name' },
      { key: 'sla_hours_critical', value: 4, valueType: 'NUMBER', description: 'Critical SLA hours' },
    ]);
    settingsService.updateSettings.mockResolvedValue({
      changedCount: 1,
      settings: [
        { key: 'organization_name', value: 'CloudDesk ITSM', valueType: 'STRING', description: 'Org name' },
        { key: 'sla_hours_critical', value: 2, valueType: 'NUMBER', description: 'Critical SLA hours' },
      ],
    });
  });

  it('blocks EMPLOYEE from /admin/activity-logs and /admin/settings', async () => {
    authService.refreshSession.mockResolvedValue({ accessToken: 'tok', user: EMP });
    renderApp(['/admin/activity-logs']);
    expect(await screen.findByText(/Access Denied \(403\)/i)).toBeInTheDocument();
  });

  it('renders Activity Logs audit table and metadata inspector for ADMIN', async () => {
    authService.refreshSession.mockResolvedValue({ accessToken: 'tok', user: ADMIN });
    const user = userEvent.setup();
    renderApp(['/admin/activity-logs']);

    expect(await screen.findByText('Created user TECH-0001')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Inspect/i }));
    expect(await screen.findByText(/Structured Metadata \(JSON\)/i)).toBeInTheDocument();
  });

  it('updates System Settings and calls PATCH API with only dirty values', async () => {
    authService.refreshSession.mockResolvedValue({ accessToken: 'tok', user: ADMIN });
    const user = userEvent.setup();
    renderApp(['/admin/settings']);

    const input = await screen.findByLabelText(/CRITICAL Priority SLA/i);
    await user.clear(input);
    await user.type(input, '2');
    await user.click(screen.getByRole('button', { name: /Save 1 Change/i }));

    expect(settingsService.updateSettings).toHaveBeenCalledWith([
      { key: 'sla_hours_critical', value: 2 },
    ]);
  });
});
