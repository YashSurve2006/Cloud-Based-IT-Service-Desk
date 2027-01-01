import { useState } from 'react';
import { KeyRound, LogOut, Save, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { ROLE_LABELS } from '../utils/constants';
import { extractApiErrorMessage, extractValidationErrors, formatDateTime, getInitials } from '../utils/formatters';

export function ProfilePage() {
  const { user, updateProfile, changePassword, logoutAll } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [profileForm, setProfileForm] = useState({
    fullName: user?.fullName || '',
    phone: user?.phone || '',
    location: user?.location || '',
  });
  const [profileErrors, setProfileErrors] = useState({});
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const [pwdForm, setPwdForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwdErrors, setPwdErrors] = useState({});
  const [isSavingPwd, setIsSavingPwd] = useState(false);

  const [logoutAllOpen, setLogoutAllOpen] = useState(false);
  const [isLoggingOutAll, setIsLoggingOutAll] = useState(false);

  async function handleProfileSubmit(e) {
    e.preventDefault();
    setProfileErrors({});
    setIsSavingProfile(true);
    try {
      await updateProfile({
        fullName: profileForm.fullName.trim(),
        phone: profileForm.phone.trim() || null,
        location: profileForm.location.trim() || null,
      });
      toast.success('Profile details updated.');
    } catch (err) {
      setProfileErrors(extractValidationErrors(err));
      toast.error(extractApiErrorMessage(err, 'Unable to update profile.'));
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function handlePasswordSubmit(e) {
    e.preventDefault();
    setPwdErrors({});
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      setPwdErrors({ confirmPassword: 'Passwords do not match.' });
      return;
    }

    setIsSavingPwd(true);
    try {
      await changePassword(pwdForm.currentPassword, pwdForm.newPassword);
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      toast.success('Password updated and other sessions revoked.');
    } catch (err) {
      setPwdErrors(extractValidationErrors(err));
      toast.error(extractApiErrorMessage(err, 'Unable to change password.'));
    } finally {
      setIsSavingPwd(false);
    }
  }

  async function handleLogoutAll() {
    setIsLoggingOutAll(true);
    try {
      await logoutAll();
      toast.info('All active sessions have been revoked.', 'Signed out everywhere');
      navigate('/login', { replace: true });
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Unable to revoke sessions.'));
    } finally {
      setIsLoggingOutAll(false);
      setLogoutAllOpen(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="My Profile & Security"
        description="Manage your contact details, password, and active login sessions."
      />

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Identity Summary Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-card lg:col-span-1">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-navy-900 text-lg font-semibold text-white">
              {getInitials(user?.fullName)}
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-slate-900">{user?.fullName}</h2>
              <p className="truncate text-xs text-slate-500">{user?.email}</p>
              <div className="mt-1.5 flex items-center gap-2">
                <StatusBadge
                  variant={user?.roleCode}
                  label={ROLE_LABELS[user?.roleCode] || user?.roleCode}
                />
                <StatusBadge variant="active" label="Active" dot />
              </div>
            </div>
          </div>

          <dl className="mt-6 space-y-3 border-t border-slate-100 pt-5 text-sm">
            <MetaRow label="Employee Code" value={<span className="font-mono text-xs">{user?.employeeCode}</span>} />
            <MetaRow label="Department" value={user?.department || '—'} />
            <MetaRow label="Job Title" value={user?.jobTitle || '—'} />
            <MetaRow label="Last Login" value={formatDateTime(user?.lastLoginAt)} />
            <MetaRow label="Member Since" value={formatDateTime(user?.createdAt)} />
          </dl>

          <div className="mt-6 border-t border-slate-100 pt-5">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-brand-600" />
              Active Sessions
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Revoke every refresh token across all browsers and devices immediately.
            </p>
            <button
              type="button"
              onClick={() => setLogoutAllOpen(true)}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-100"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign out from all sessions
            </button>
          </div>
        </div>

        {/* Forms Column */}
        <div className="space-y-6 lg:col-span-2">
          <form
            onSubmit={handleProfileSubmit}
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-card"
          >
            <h2 className="text-base font-semibold text-slate-900">Contact Details</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Role, email, and employee code can only be changed by an Administrator.
            </p>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="profile-name" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Full name
                </label>
                <input
                  id="profile-name"
                  required
                  value={profileForm.fullName}
                  onChange={(e) => setProfileForm((f) => ({ ...f, fullName: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-500"
                />
                {profileErrors.fullName ? (
                  <p className="mt-1 text-xs text-rose-600">{profileErrors.fullName}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="profile-phone" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Phone
                </label>
                <input
                  id="profile-phone"
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm((f) => ({ ...f, phone: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-500"
                />
                {profileErrors.phone ? (
                  <p className="mt-1 text-xs text-rose-600">{profileErrors.phone}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="profile-location" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Office / location
                </label>
                <input
                  id="profile-location"
                  value={profileForm.location}
                  onChange={(e) => setProfileForm((f) => ({ ...f, location: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-500"
                />
                {profileErrors.location ? (
                  <p className="mt-1 text-xs text-rose-600">{profileErrors.location}</p>
                ) : null}
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="submit"
                disabled={isSavingProfile}
                className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                {isSavingProfile ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>

          <form
            onSubmit={handlePasswordSubmit}
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-card"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-brand-600" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">Change Password</h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Minimum 12 characters with uppercase, lowercase, number, and symbol.
            </p>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="cur-pwd" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Current password
                </label>
                <input
                  id="cur-pwd"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={pwdForm.currentPassword}
                  onChange={(e) => setPwdForm((f) => ({ ...f, currentPassword: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-500"
                />
                {pwdErrors.currentPassword ? (
                  <p className="mt-1 text-xs text-rose-600">{pwdErrors.currentPassword}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="new-pwd" className="mb-1.5 block text-xs font-medium text-slate-700">
                  New password
                </label>
                <input
                  id="new-pwd"
                  type="password"
                  required
                  autoComplete="new-password"
                  value={pwdForm.newPassword}
                  onChange={(e) => setPwdForm((f) => ({ ...f, newPassword: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-500"
                />
                {pwdErrors.newPassword ? (
                  <p className="mt-1 text-xs text-rose-600">{pwdErrors.newPassword}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="conf-pwd" className="mb-1.5 block text-xs font-medium text-slate-700">
                  Confirm new password
                </label>
                <input
                  id="conf-pwd"
                  type="password"
                  required
                  autoComplete="new-password"
                  value={pwdForm.confirmPassword}
                  onChange={(e) => setPwdForm((f) => ({ ...f, confirmPassword: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-500"
                />
                {pwdErrors.confirmPassword ? (
                  <p className="mt-1 text-xs text-rose-600">{pwdErrors.confirmPassword}</p>
                ) : null}
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="submit"
                disabled={isSavingPwd}
                className="inline-flex items-center gap-2 rounded-lg bg-navy-800 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-navy-700 disabled:opacity-60"
              >
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                {isSavingPwd ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
        </div>
      </div>

      <ConfirmDialog
        isOpen={logoutAllOpen}
        onClose={() => setLogoutAllOpen(false)}
        onConfirm={handleLogoutAll}
        isSubmitting={isLoggingOutAll}
        title="Sign out from all sessions"
        confirmLabel="Sign out everywhere"
        message="This will revoke all active refresh tokens on every device including this browser. You will need to sign in again."
      />
    </div>
  );
}

function MetaRow({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-slate-800">{value}</dd>
    </div>
  );
}
