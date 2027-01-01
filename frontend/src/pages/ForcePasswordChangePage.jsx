import { useState } from 'react';
import { AlertCircle, KeyRound, LogOut, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { AuthLayout } from '../layouts/AuthLayout';
import { ROLE_HOME_PATHS } from '../utils/constants';
import { extractApiErrorMessage, extractValidationErrors } from '../utils/formatters';

export function ForcePasswordChangePage() {
  const { user, changePassword, logout } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMessage('');
    setFieldErrors({});

    if (newPassword !== confirmPassword) {
      setFieldErrors({ confirmPassword: 'Passwords do not match.' });
      return;
    }

    setIsSubmitting(true);
    try {
      await changePassword(currentPassword, newPassword);
      toast.success('Your password has been updated securely.', 'Password changed');
      navigate(ROLE_HOME_PATHS[user?.roleCode] || '/profile', { replace: true });
    } catch (err) {
      setErrorMessage(extractApiErrorMessage(err, 'Unable to change password.'));
      setFieldErrors(extractValidationErrors(err));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <AuthLayout>
      <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-elevated sm:p-9">
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
          <KeyRound className="h-5 w-5" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-semibold tracking-tight text-slate-900">Update your password</h2>
        <p className="mt-1 text-sm text-slate-600">
          {user?.mustChangePassword
            ? 'Your account uses a temporary password. You must choose a strong personal password before continuing.'
            : 'Choose a strong password to protect your account and rotate active sessions.'}
        </p>

        {errorMessage ? (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="currentPassword" className="mb-1.5 block text-sm font-medium text-slate-700">
              Current / temporary password
            </label>
            <input
              id="currentPassword"
              type="password"
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-brand-500"
            />
            {fieldErrors.currentPassword ? (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.currentPassword}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="newPassword" className="mb-1.5 block text-sm font-medium text-slate-700">
              New password
            </label>
            <input
              id="newPassword"
              type="password"
              autoComplete="new-password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-brand-500"
            />
            {fieldErrors.newPassword ? (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.newPassword}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="confirmPassword" className="mb-1.5 block text-sm font-medium text-slate-700">
              Confirm new password
            </label>
            <input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-brand-500"
            />
            {fieldErrors.confirmPassword ? (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.confirmPassword}</p>
            ) : null}
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            <div className="flex items-center gap-1.5 font-semibold text-slate-700">
              <ShieldCheck className="h-3.5 w-3.5 text-brand-600" />
              Password policy
            </div>
            <p className="mt-1">At least 12 characters with uppercase, lowercase, number, and symbol.</p>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
          >
            {isSubmitting ? 'Updating password...' : 'Update password & continue'}
          </button>
        </form>

        <button
          type="button"
          onClick={handleLogout}
          className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
        >
          <LogOut className="h-4 w-4" />
          Sign out instead
        </button>
      </div>
    </AuthLayout>
  );
}
