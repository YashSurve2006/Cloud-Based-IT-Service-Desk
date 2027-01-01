import { useCallback, useEffect, useState } from 'react';
import { Eye, KeyRound, Pencil, Plus, Power, Search } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DataTable } from '../components/DataTable';
import { ErrorState } from '../components/ErrorState';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../hooks/useAuth';
import { useDebounce } from '../hooks/useDebounce';
import { useToast } from '../hooks/useToast';
import {
  createUser,
  getUserById,
  listUsers,
  resetUserPassword,
  updateUser,
  updateUserStatus,
} from '../services/userService';
import { ROLE_LABELS, ROLE_OPTIONS, ROLES } from '../utils/constants';
import { extractApiErrorMessage, extractValidationErrors, formatDateTime } from '../utils/formatters';

const EMPTY_CREATE_FORM = {
  employeeCode: '',
  fullName: '',
  email: '',
  roleCode: ROLES.EMPLOYEE,
  department: '',
  jobTitle: '',
  phone: '',
  location: '',
  temporaryPassword: '',
};

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const { toast } = useToast();

  const [users, setUsers] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 10, totalItems: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const debouncedSearch = useDebounce(searchInput, 300);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  // Modal states
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(EMPTY_CREATE_FORM);
  const [createErrors, setCreateErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);

  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [editErrors, setEditErrors] = useState({});

  const [viewDetail, setViewDetail] = useState(null);
  const [statusTarget, setStatusTarget] = useState(null);
  const [resetTarget, setResetTarget] = useState(null);
  const [tempPassword, setTempPassword] = useState('');
  const [resetError, setResetError] = useState('');

  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const result = await listUsers({
        page,
        limit: 10,
        role: roleFilter || undefined,
        isActive: statusFilter || undefined,
        search: debouncedSearch || undefined,
      });
      setUsers(result.users);
      setMeta(result.meta);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Unable to load users from database.'));
    } finally {
      setIsLoading(false);
    }
  }, [page, roleFilter, statusFilter, debouncedSearch]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  function openEditModal(target) {
    setEditTarget(target);
    setEditErrors({});
    setEditForm({
      employeeCode: target.employeeCode,
      fullName: target.fullName,
      email: target.email,
      roleCode: target.roleCode,
      department: target.department || '',
      jobTitle: target.jobTitle || '',
      phone: target.phone || '',
      location: target.location || '',
    });
  }

  async function openViewModal(target) {
    try {
      const detail = await getUserById(target.id);
      setViewDetail(detail);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Could not fetch user details.'));
    }
  }

  async function handleCreateSubmit(e) {
    e.preventDefault();
    setIsSaving(true);
    setCreateErrors({});
    try {
      const created = await createUser(createForm);
      toast.success(`Account ${created.employeeCode} created. Password change required on first login.`);
      setCreateOpen(false);
      setCreateForm(EMPTY_CREATE_FORM);
      setPage(1);
      fetchUsers();
    } catch (err) {
      setCreateErrors(extractValidationErrors(err));
      toast.error(extractApiErrorMessage(err, 'Could not create user account.'));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleEditSubmit(e) {
    e.preventDefault();
    if (!editTarget) return;
    setIsSaving(true);
    setEditErrors({});
    try {
      const updated = await updateUser(editTarget.id, editForm);
      toast.success(`Updated ${updated.fullName}.`);
      setEditTarget(null);
      fetchUsers();
    } catch (err) {
      setEditErrors(extractValidationErrors(err));
      toast.error(extractApiErrorMessage(err, 'Could not update user account.'));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleConfirmStatus() {
    if (!statusTarget) return;
    setIsSaving(true);
    try {
      const nextActive = !statusTarget.isActive;
      await updateUserStatus(statusTarget.id, nextActive);
      toast.success(
        nextActive
          ? `${statusTarget.fullName} has been reactivated.`
          : `${statusTarget.fullName} has been deactivated and signed out.`
      );
      setStatusTarget(null);
      fetchUsers();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Could not update account status.'));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleResetPassword(e) {
    e.preventDefault();
    if (!resetTarget) return;
    setIsSaving(true);
    setResetError('');
    try {
      await resetUserPassword(resetTarget.id, tempPassword);
      toast.success(`Temporary password issued for ${resetTarget.employeeCode}. Active sessions revoked.`);
      setResetTarget(null);
      setTempPassword('');
      fetchUsers();
    } catch (err) {
      setResetError(extractApiErrorMessage(err, 'Could not reset password.'));
    } finally {
      setIsSaving(false);
    }
  }

  const columns = [
    {
      key: 'employeeCode',
      label: 'Code',
      render: (row) => <span className="font-mono text-xs font-medium text-slate-900">{row.employeeCode}</span>,
    },
    {
      key: 'fullName',
      label: 'User',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.fullName}</p>
          <p className="text-xs text-slate-500">{row.email}</p>
        </div>
      ),
    },
    {
      key: 'roleCode',
      label: 'Role',
      render: (row) => (
        <StatusBadge variant={row.roleCode} label={ROLE_LABELS[row.roleCode] || row.roleCode} />
      ),
    },
    {
      key: 'department',
      label: 'Department',
      render: (row) => <span className="text-sm text-slate-600">{row.department || '—'}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <div className="flex flex-col items-start gap-1">
          <StatusBadge
            variant={row.isActive ? 'active' : 'inactive'}
            label={row.isActive ? 'Active' : 'Inactive'}
            dot
          />
          {row.mustChangePassword ? (
            <span className="text-[11px] font-medium text-amber-700">Temp password</span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'lastLoginAt',
      label: 'Last Login',
      render: (row) => <span className="text-xs text-slate-500">{formatDateTime(row.lastLoginAt)}</span>,
    },
    {
      key: 'actions',
      label: 'Actions',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (row) => {
        const isSelf = row.id === currentUser?.id;
        return (
          <div className="inline-flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => openViewModal(row)}
              title="View details"
              aria-label={`View ${row.fullName}`}
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <Eye className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => openEditModal(row)}
              title="Edit user"
              aria-label={`Edit ${row.fullName}`}
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-brand-50 hover:text-brand-700"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setResetTarget(row);
                setTempPassword('');
                setResetError('');
              }}
              title="Reset temporary password"
              aria-label={`Reset password for ${row.fullName}`}
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-amber-50 hover:text-amber-700"
            >
              <KeyRound className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={isSelf && row.isActive}
              onClick={() => setStatusTarget(row)}
              title={
                isSelf && row.isActive
                  ? 'You cannot deactivate your own account'
                  : row.isActive
                    ? 'Deactivate user'
                    : 'Activate user'
              }
              aria-label={row.isActive ? `Deactivate ${row.fullName}` : `Activate ${row.fullName}`}
              className={`rounded-lg p-1.5 transition disabled:cursor-not-allowed disabled:opacity-35 ${
                row.isActive
                  ? 'text-slate-500 hover:bg-rose-50 hover:text-rose-700'
                  : 'text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700'
              }`}
            >
              <Power className="h-4 w-4" />
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <div>
      <PageHeader
        title="Users & Technicians"
        description="Provision employee, technician, and administrator accounts with strict RBAC controls."
        actions={
          <button
            type="button"
            onClick={() => {
              setCreateErrors({});
              setCreateForm(EMPTY_CREATE_FORM);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add User
          </button>
        }
      />

      <div className="mb-4 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setPage(1);
            }}
            placeholder="Search by name, email, or employee code..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by role"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-500"
        >
          <option value="">All roles</option>
          {ROLE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by status"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-500"
        >
          <option value="">All statuses</option>
          <option value="true">Active only</option>
          <option value="false">Inactive only</option>
        </select>
      </div>

      {error ? (
        <ErrorState title="Could not load users" message={error} onRetry={fetchUsers} />
      ) : (
        <DataTable
          columns={columns}
          rows={users}
          isLoading={isLoading}
          meta={meta}
          onPageChange={setPage}
          emptyTitle="No matching users"
          emptyDescription="Adjust your filters or add a new account to get started."
        />
      )}

      {/* Create User Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Provision New User"
        subtitle="New accounts receive a temporary password and must change it at first login."
        size="lg"
      >
        <form onSubmit={handleCreateSubmit} className="grid gap-4 sm:grid-cols-2">
          <FormField label="Employee code" required error={createErrors.employeeCode}>
            <input
              required
              placeholder="EMP-0002"
              value={createForm.employeeCode}
              onChange={(e) => setCreateForm((f) => ({ ...f, employeeCode: e.target.value }))}
              className={inputClass}
            />
          </FormField>
          <FormField label="Role" required error={createErrors.roleCode}>
            <select
              value={createForm.roleCode}
              onChange={(e) => setCreateForm((f) => ({ ...f, roleCode: e.target.value }))}
              className={inputClass}
            >
              {ROLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Full name" required error={createErrors.fullName}>
            <input
              required
              value={createForm.fullName}
              onChange={(e) => setCreateForm((f) => ({ ...f, fullName: e.target.value }))}
              className={inputClass}
            />
          </FormField>
          <FormField label="Email address" required error={createErrors.email}>
            <input
              required
              type="email"
              value={createForm.email}
              onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
              className={inputClass}
            />
          </FormField>
          <FormField label="Department" error={createErrors.department}>
            <input
              value={createForm.department}
              onChange={(e) => setCreateForm((f) => ({ ...f, department: e.target.value }))}
              className={inputClass}
            />
          </FormField>
          <FormField label="Job title" error={createErrors.jobTitle}>
            <input
              value={createForm.jobTitle}
              onChange={(e) => setCreateForm((f) => ({ ...f, jobTitle: e.target.value }))}
              className={inputClass}
            />
          </FormField>
          <FormField label="Phone" error={createErrors.phone}>
            <input
              value={createForm.phone}
              onChange={(e) => setCreateForm((f) => ({ ...f, phone: e.target.value }))}
              className={inputClass}
            />
          </FormField>
          <FormField label="Location" error={createErrors.location}>
            <input
              value={createForm.location}
              onChange={(e) => setCreateForm((f) => ({ ...f, location: e.target.value }))}
              className={inputClass}
            />
          </FormField>
          <div className="sm:col-span-2">
            <FormField
              label="Temporary password"
              required
              hint="Minimum 12 characters with uppercase, lowercase, number, and symbol."
              error={createErrors.temporaryPassword}
            >
              <input
                required
                type="password"
                autoComplete="new-password"
                value={createForm.temporaryPassword}
                onChange={(e) => setCreateForm((f) => ({ ...f, temporaryPassword: e.target.value }))}
                className={inputClass}
              />
            </FormField>
          </div>
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 sm:col-span-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {isSaving ? 'Creating...' : 'Create User'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit User Modal */}
      <Modal
        isOpen={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Edit User — ${editTarget?.employeeCode || ''}`}
        subtitle="Changing a user's role revokes their active sessions immediately."
        size="lg"
      >
        <form onSubmit={handleEditSubmit} className="grid gap-4 sm:grid-cols-2">
          <FormField label="Employee code" required error={editErrors.employeeCode}>
            <input
              required
              value={editForm.employeeCode || ''}
              onChange={(e) => setEditForm((f) => ({ ...f, employeeCode: e.target.value }))}
              className={inputClass}
            />
          </FormField>
          <FormField label="Role" required error={editErrors.roleCode}>
            <select
              value={editForm.roleCode || ROLES.EMPLOYEE}
              disabled={editTarget?.id === currentUser?.id}
              onChange={(e) => setEditForm((f) => ({ ...f, roleCode: e.target.value }))}
              className={`${inputClass} disabled:bg-slate-100`}
            >
              {ROLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Full name" required error={editErrors.fullName}>
            <input
              required
              value={editForm.fullName || ''}
              onChange={(e) => setEditForm((f) => ({ ...f, fullName: e.target.value }))}
              className={inputClass}
            />
          </FormField>
          <FormField label="Email address" required error={editErrors.email}>
            <input
              required
              type="email"
              value={editForm.email || ''}
              onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
              className={inputClass}
            />
          </FormField>
          <FormField label="Department" error={editErrors.department}>
            <input
              value={editForm.department || ''}
              onChange={(e) => setEditForm((f) => ({ ...f, department: e.target.value }))}
              className={inputClass}
            />
          </FormField>
          <FormField label="Job title" error={editErrors.jobTitle}>
            <input
              value={editForm.jobTitle || ''}
              onChange={(e) => setEditForm((f) => ({ ...f, jobTitle: e.target.value }))}
              className={inputClass}
            />
          </FormField>
          <FormField label="Phone" error={editErrors.phone}>
            <input
              value={editForm.phone || ''}
              onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
              className={inputClass}
            />
          </FormField>
          <FormField label="Location" error={editErrors.location}>
            <input
              value={editForm.location || ''}
              onChange={(e) => setEditForm((f) => ({ ...f, location: e.target.value }))}
              className={inputClass}
            />
          </FormField>
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 sm:col-span-2">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {isSaving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Detail Modal */}
      <Modal
        isOpen={Boolean(viewDetail)}
        onClose={() => setViewDetail(null)}
        title={viewDetail?.user?.fullName || 'User Details'}
        subtitle={viewDetail?.user?.employeeCode}
        size="md"
      >
        {viewDetail?.user ? (
          <div className="space-y-5">
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <DetailItem label="Email" value={viewDetail.user.email} />
              <DetailItem
                label="Role"
                value={
                  <StatusBadge
                    variant={viewDetail.user.roleCode}
                    label={ROLE_LABELS[viewDetail.user.roleCode] || viewDetail.user.roleCode}
                  />
                }
              />
              <DetailItem label="Department" value={viewDetail.user.department || '—'} />
              <DetailItem label="Job Title" value={viewDetail.user.jobTitle || '—'} />
              <DetailItem label="Phone" value={viewDetail.user.phone || '—'} />
              <DetailItem label="Location" value={viewDetail.user.location || '—'} />
              <DetailItem label="Last Login" value={formatDateTime(viewDetail.user.lastLoginAt)} />
              <DetailItem label="Created" value={formatDateTime(viewDetail.user.createdAt)} />
            </dl>

            <div className="grid grid-cols-3 gap-3 border-t border-slate-200 pt-4 text-center">
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
                  {viewDetail.summary?.ticketsRequested ?? 0}
                </p>
                <p className="text-xs text-slate-500">Tickets Requested</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
                  {viewDetail.summary?.ticketsAssigned ?? 0}
                </p>
                <p className="text-xs text-slate-500">Tickets Assigned</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
                  {viewDetail.summary?.activeAssets ?? 0}
                </p>
                <p className="text-xs text-slate-500">Active Assets</p>
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        isOpen={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title="Reset Temporary Password"
        subtitle={resetTarget ? `${resetTarget.fullName} (${resetTarget.employeeCode})` : ''}
        size="sm"
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          <p className="text-xs leading-relaxed text-slate-600">
            All active sessions for this user will be revoked immediately, and they will be required to change this password on their next sign-in.
          </p>
          <FormField
            label="New temporary password"
            required
            error={resetError}
            hint="At least 12 characters with upper, lower, number, and symbol."
          >
            <input
              required
              type="password"
              autoComplete="new-password"
              value={tempPassword}
              onChange={(e) => setTempPassword(e.target.value)}
              className={inputClass}
            />
          </FormField>
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setResetTarget(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-60"
            >
              {isSaving ? 'Resetting...' : 'Reset Password'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Activate / Deactivate Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        onConfirm={handleConfirmStatus}
        isSubmitting={isSaving}
        tone={statusTarget?.isActive ? 'danger' : 'primary'}
        title={statusTarget?.isActive ? 'Deactivate Account' : 'Reactivate Account'}
        confirmLabel={statusTarget?.isActive ? 'Deactivate' : 'Activate'}
        message={
          statusTarget?.isActive
            ? `Deactivating ${statusTarget?.fullName} will immediately revoke all active refresh sessions and prevent them from signing in.`
            : `Reactivating ${statusTarget?.fullName} will allow them to sign in again using their existing credentials.`
        }
      />
    </div>
  );
}

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500';

function FormField({ label, required, hint, error, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-slate-700">
        {label} {required ? <span className="text-rose-500">*</span> : null}
      </span>
      {children}
      {hint && !error ? <span className="mt-1 block text-[11px] text-slate-500">{hint}</span> : null}
      {error ? <span className="mt-1 block text-xs text-rose-600">{error}</span> : null}
    </label>
  );
}

function DetailItem({ label, value }) {
  return (
    <div>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-1 text-slate-900">{value}</dd>
    </div>
  );
}
