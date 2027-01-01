import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { NotificationProvider } from '../context/NotificationContext';
import { ToastProvider } from '../context/ToastContext';
import { AppRoutes } from '../routes/AppRoutes';
import * as attachmentService from '../services/attachmentService';
import * as authService from '../services/authService';
import * as notificationService from '../services/notificationService';
import * as ticketService from '../services/ticketService';
import * as userService from '../services/userService';

vi.mock('../services/attachmentService');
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

const ADMIN = {
  id: 1,
  employeeCode: 'ADM-0001',
  fullName: 'Alice Admin',
  email: 'admin@local.dev',
  roleCode: 'ADMIN',
  isActive: true,
  mustChangePassword: false,
};

const EMPLOYEE = {
  id: 3,
  employeeCode: 'EMP-0001',
  fullName: 'Eve Employee',
  email: 'employee@local.dev',
  roleCode: 'EMPLOYEE',
  isActive: true,
  mustChangePassword: false,
};

const SAMPLE_NOTIFICATIONS = [
  {
    id: 101,
    type: 'TICKET_ASSIGNED',
    title: 'Ticket TKT-2027-0001 assigned',
    message: 'Tom Tech is now working on your VPN issue.',
    entityType: 'TICKET',
    entityId: 1,
    isRead: false,
    snsDelivered: true,
    createdAt: new Date(Date.now() - 60_000).toISOString(),
  },
  {
    id: 102,
    type: 'ASSET_ASSIGNED',
    title: 'Laptop AST-2027-0005 assigned',
    message: 'Dell Latitude 5540 assigned to you.',
    entityType: 'ASSET',
    entityId: 5,
    isRead: true,
    snsDelivered: false,
    createdAt: new Date(Date.now() - 3_600_000).toISOString(),
  },
];

const SAMPLE_TICKET = {
  id: 1,
  ticketNumber: 'TKT-2027-0001',
  title: 'VPN disconnects frequently',
  description: 'Connection drops every few minutes.',
  category: 'NETWORK',
  priority: 'HIGH',
  status: 'IN_PROGRESS',
  requester: { id: 3, employeeCode: 'EMP-0001', fullName: 'Eve Employee', email: 'employee@local.dev' },
  assignee: { id: 2, employeeCode: 'TECH-0001', fullName: 'Tom Tech', email: 'tech@local.dev' },
  asset: null,
  resolutionNotes: null,
  reopenedCount: 0,
  dueAt: '2027-01-02T10:00:00.000Z',
  isOverdue: false,
  commentCount: 0,
  attachmentCount: 2,
  createdAt: '2027-01-01T10:00:00.000Z',
  updatedAt: '2027-01-01T10:00:00.000Z',
};

const SAMPLE_ATTACHMENTS = [
  {
    id: 11,
    ticketId: 1,
    storageProvider: 'local',
    originalName: 'network-diag.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: 2048,
    sha256Checksum: 'abc123',
    uploadedBy: { id: 3, employeeCode: 'EMP-0001', fullName: 'Eve Employee', roleCode: 'EMPLOYEE' },
    createdAt: '2027-01-01T10:05:00.000Z',
  },
  {
    id: 12,
    ticketId: 1,
    storageProvider: 'local',
    originalName: 'tech-capture.png',
    mimeType: 'image/png',
    fileSizeBytes: 4096,
    sha256Checksum: 'def456',
    uploadedBy: { id: 2, employeeCode: 'TECH-0001', fullName: 'Tom Tech', roleCode: 'TECHNICIAN' },
    createdAt: '2027-01-01T10:10:00.000Z',
  },
];

describe('Phase 6 Notifications Inbox, Header Badge & Ticket Attachments UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    notificationService.getUnreadCount.mockResolvedValue(1);
    notificationService.listNotifications.mockResolvedValue({
      notifications: SAMPLE_NOTIFICATIONS,
      meta: { page: 1, limit: 20, totalItems: 2, totalPages: 1, unreadCount: 1 },
    });
    notificationService.markNotificationRead.mockResolvedValue({ updated: true, unreadCount: 0 });
    notificationService.markAllNotificationsRead.mockResolvedValue({ updatedCount: 1, unreadCount: 0 });
    notificationService.deleteNotification.mockResolvedValue({ deleted: true, unreadCount: 0 });

    ticketService.getTicketById.mockResolvedValue(SAMPLE_TICKET);
    ticketService.listTicketComments.mockResolvedValue([]);
    ticketService.listTicketHistory.mockResolvedValue([]);
    userService.listTechnicians.mockResolvedValue([]);

    attachmentService.listAttachments.mockResolvedValue(SAMPLE_ATTACHMENTS);
    attachmentService.uploadAttachment.mockResolvedValue(SAMPLE_ATTACHMENTS[0]);
    attachmentService.downloadAttachment.mockResolvedValue();
    attachmentService.deleteAttachment.mockResolvedValue({ deleted: true });
  });

  it('shows live unread badge in header and caps values above 99 at 99+', async () => {
    authService.refreshSession.mockResolvedValue({ accessToken: 'tok', user: EMPLOYEE });
    notificationService.getUnreadCount.mockResolvedValue(120);
    notificationService.listNotifications.mockResolvedValue({
      notifications: SAMPLE_NOTIFICATIONS,
      meta: { page: 1, limit: 20, totalItems: 2, totalPages: 1, unreadCount: 120 },
    });

    renderApp(['/notifications']);

    const badge = await screen.findByTestId('topbar-unread-badge');
    expect(badge).toHaveTextContent('99+');
  });

  it('renders notifications inbox, filters by Unread/Read, and performs mark-read, mark-all, and delete actions', async () => {
    authService.refreshSession.mockResolvedValue({ accessToken: 'tok', user: EMPLOYEE });
    const user = userEvent.setup();

    renderApp(['/notifications']);

    expect(await screen.findByText('Ticket TKT-2027-0001 assigned')).toBeInTheDocument();
    expect(screen.getByText('Laptop AST-2027-0005 assigned')).toBeInTheDocument();
    expect(screen.getAllByText('SNS Published')).toHaveLength(1);

    // Filter to Unread
    await user.click(screen.getByRole('tab', { name: /^Unread$/i }));
    await waitFor(() => {
      expect(notificationService.listNotifications).toHaveBeenCalledWith({
        page: 1,
        limit: 20,
        isRead: false,
      });
    });

    // Mark single as read
    await user.click(screen.getByRole('button', { name: /^Mark read$/i }));
    await waitFor(() => {
      expect(notificationService.markNotificationRead).toHaveBeenCalledWith(101);
    });

    // Mark all read
    await user.click(screen.getByRole('button', { name: /Mark all as read/i }));
    await waitFor(() => {
      expect(notificationService.markAllNotificationsRead).toHaveBeenCalledTimes(1);
    });

    // Delete notification
    await user.click(screen.getByRole('button', { name: /Delete notification Laptop AST-2027-0005 assigned/i }));
    await waitFor(() => {
      expect(notificationService.deleteNotification).toHaveBeenCalledWith(102);
    });
  });

  it('validates files, uploads, downloads, and enforces delete UI authorization in Ticket Attachments tab', async () => {
    authService.refreshSession.mockResolvedValue({ accessToken: 'tok', user: EMPLOYEE });
    const user = userEvent.setup();

    renderApp(['/tickets/1']);

    await screen.findByText('VPN disconnects frequently');
    await user.click(screen.getByRole('button', { name: /Attachments \(2\)/i }));

    expect(await screen.findByText('network-diag.pdf')).toBeInTheDocument();
    expect(screen.getByText('tech-capture.png')).toBeInTheDocument();

    // Employee can delete own attachment, NOT technician's attachment
    expect(screen.getByRole('button', { name: /Delete network-diag\.pdf/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Delete tech-capture\.png/i })).not.toBeInTheDocument();

    // Reject disallowed .exe via file input (fireEvent bypasses accept attribute filter in userEvent)
    const fileInput = screen.getByLabelText(/Upload attachment file/i);
    const badFile = new File(['MZ'], 'virus.exe', { type: 'application/octet-stream' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(await screen.findByRole('alert')).toHaveTextContent(/Unsupported file type/i);
    expect(attachmentService.uploadAttachment).not.toHaveBeenCalled();

    // Upload valid PDF
    const goodFile = new File(['%PDF-1.4\n'], 'logs.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [goodFile] } });
    await waitFor(() => {
      expect(attachmentService.uploadAttachment).toHaveBeenCalledWith(1, goodFile, expect.any(Function));
    });

    // Download action
    const dlButtons = screen.getAllByRole('button', { name: /Download/i });
    await user.click(dlButtons[0]);
    expect(attachmentService.downloadAttachment).toHaveBeenCalledWith(1, SAMPLE_ATTACHMENTS[0]);
  });

  it('shows delete button for all attachments when user is ADMIN even on CLOSED tickets', async () => {
    authService.refreshSession.mockResolvedValue({ accessToken: 'tok', user: ADMIN });
    ticketService.getTicketById.mockResolvedValue({ ...SAMPLE_TICKET, status: 'CLOSED' });
    const user = userEvent.setup();

    renderApp(['/tickets/1']);
    await screen.findByText('VPN disconnects frequently');
    await user.click(screen.getByRole('button', { name: /Attachments \(2\)/i }));

    expect(await screen.findByRole('button', { name: /Delete network-diag\.pdf/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Delete tech-capture\.png/i })).toBeInTheDocument();
  });
});
