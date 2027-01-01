import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { NotificationProvider } from '../context/NotificationContext';
import { ToastProvider } from '../context/ToastContext';
import { AppRoutes } from '../routes/AppRoutes';
import * as assetService from '../services/assetService';
import * as authService from '../services/authService';
import * as notificationService from '../services/notificationService';
import * as ticketService from '../services/ticketService';
import * as userService from '../services/userService';

vi.mock('../services/assetService');
vi.mock('../services/authService');
vi.mock('../services/notificationService');
vi.mock('../services/ticketService');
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

const EMPLOYEE = {
  id: 3,
  employeeCode: 'EMP-0001',
  fullName: 'Demo Employee',
  email: 'employee@local.dev',
  roleCode: 'EMPLOYEE',
  roleName: 'Employee',
  isActive: true,
  mustChangePassword: false,
};

const TECH = {
  id: 2,
  employeeCode: 'TECH-0001',
  fullName: 'Demo Technician',
  email: 'tech@local.dev',
  roleCode: 'TECHNICIAN',
  roleName: 'Technician',
  isActive: true,
  mustChangePassword: false,
};

const SAMPLE_TICKET = {
  id: 1,
  ticketNumber: 'TKT-2027-0001',
  title: 'VPN drops intermittently',
  description: 'Disconnects every 15 minutes on corporate laptop.',
  category: 'NETWORK',
  priority: 'HIGH',
  status: 'ASSIGNED',
  requester: { id: 3, employeeCode: 'EMP-0001', fullName: 'Demo Employee', email: 'employee@local.dev', department: 'Ops' },
  assignee: { id: 2, employeeCode: 'TECH-0001', fullName: 'Demo Technician', email: 'tech@local.dev' },
  asset: null,
  resolutionNotes: null,
  reopenedCount: 0,
  dueAt: '2027-01-02T10:00:00.000Z',
  isOverdue: false,
  commentCount: 1,
  attachmentCount: 0,
  createdAt: '2027-01-01T10:00:00.000Z',
  updatedAt: '2027-01-01T10:00:00.000Z',
};

describe('Phase 3 Tickets UI & Role Controls', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ticketService.listTickets.mockResolvedValue({
      tickets: [SAMPLE_TICKET],
      permissions: { canSelfAssign: true },
      meta: { page: 1, limit: 15, totalItems: 1, totalPages: 1 },
    });
    ticketService.getTicketById.mockResolvedValue(SAMPLE_TICKET);
    ticketService.listTicketComments.mockResolvedValue([]);
    ticketService.listTicketHistory.mockResolvedValue([
      {
        id: 1,
        ticketId: 1,
        actor: { id: 3, fullName: 'Demo Employee', roleCode: 'EMPLOYEE' },
        action: 'CREATED',
        newValue: 'OPEN',
        createdAt: '2027-01-01T10:00:00.000Z',
      },
    ]);
    userService.listUsers.mockResolvedValue({ users: [], meta: { totalItems: 0 } });
    userService.listTechnicians.mockResolvedValue([]);
    assetService.listAssets.mockResolvedValue({ assets: [], meta: { totalItems: 0 } });
    assetService.listMyAssets.mockResolvedValue([]);
    notificationService.getUnreadCount.mockResolvedValue(0);
  });

  it('renders ticket list for EMPLOYEE with Create Ticket CTA', async () => {
    authService.refreshSession.mockResolvedValue({ accessToken: 'tok', user: EMPLOYEE });
    renderApp(['/tickets']);

    expect(await screen.findByText('TKT-2027-0001')).toBeInTheDocument();
    expect(screen.getByText('VPN drops intermittently')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Create Ticket/i }).length).toBeGreaterThanOrEqual(1);
  });

  it('hides internal note toggle from EMPLOYEE on ticket detail page', async () => {
    authService.refreshSession.mockResolvedValue({ accessToken: 'tok', user: EMPLOYEE });
    renderApp(['/tickets/1']);

    expect(await screen.findByText('VPN drops intermittently')).toBeInTheDocument();
    expect(screen.queryByText(/Internal note \(IT staff only\)/i)).not.toBeInTheDocument();
  });

  it('shows internal note toggle and Start Work button to assigned TECHNICIAN', async () => {
    authService.refreshSession.mockResolvedValue({ accessToken: 'tok', user: TECH });
    renderApp(['/tickets/1']);

    expect(await screen.findByText('VPN drops intermittently')).toBeInTheDocument();
    expect(screen.getByText(/Internal note \(IT staff only\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Start Work/i })).toBeInTheDocument();
  });

  it('submits a new ticket via CreateTicketPage and navigates to detail view', async () => {
    authService.refreshSession.mockResolvedValue({ accessToken: 'tok', user: EMPLOYEE });
    ticketService.createTicket.mockResolvedValue({ ...SAMPLE_TICKET, id: 9, ticketNumber: 'TKT-2027-0009' });

    const user = userEvent.setup();
    renderApp(['/tickets/new']);

    await screen.findByRole('heading', { name: /Create Support Ticket/i });
    await user.type(screen.getByLabelText(/Ticket subject/i), 'Laptop battery drains fast');
    await user.type(screen.getByLabelText(/Detailed description/i), 'Battery drops from 100% to 10% in 45 minutes.');
    await user.click(screen.getByRole('button', { name: /Submit Ticket/i }));

    expect(await screen.findByText('TKT-2027-0001')).toBeInTheDocument();
    expect(ticketService.createTicket).toHaveBeenCalledWith({
      title: 'Laptop battery drains fast',
      description: 'Battery drops from 100% to 10% in 45 minutes.',
      category: 'SOFTWARE',
      priority: 'MEDIUM',
    });
  });
});
