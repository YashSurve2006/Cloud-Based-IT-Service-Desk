import { useEffect, useState } from 'react';
import { ArrowLeft, Info, Send } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { listAssets, listMyAssets } from '../services/assetService';
import { createTicket } from '../services/ticketService';
import { listUsers } from '../services/userService';
import { ROLES, TICKET_CATEGORY_OPTIONS, TICKET_PRIORITY_OPTIONS } from '../utils/constants';
import { extractApiErrorMessage, extractValidationErrors } from '../utils/formatters';

export function CreateTicketPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const isAdmin = user?.roleCode === ROLES.ADMIN;

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'SOFTWARE',
    priority: 'MEDIUM',
    assetId: searchParams.get('assetId') || '',
    requesterId: '',
  });
  const [requesters, setRequesters] = useState([]);
  const [assetOptions, setAssetOptions] = useState([]);
  const [fieldErrors, setFieldErrors] = useState({});
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isAdmin) {
      listUsers({ isActive: 'true', limit: 100 })
        .then((res) => setRequesters(res.users))
        .catch(() => {});
      listAssets({ limit: 100 })
        .then((res) => setAssetOptions(res.assets))
        .catch(() => {});
    } else {
      listMyAssets(false)
        .then((rows) => setAssetOptions(rows.map((r) => r.asset)))
        .catch(() => {});
    }
  }, [isAdmin]);

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMessage('');
    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category,
        priority: form.priority,
        ...(form.assetId ? { assetId: Number(form.assetId) } : {}),
        ...(isAdmin && form.requesterId ? { requesterId: Number(form.requesterId) } : {}),
      };
      const ticket = await createTicket(payload);
      toast.success(`Ticket ${ticket.ticketNumber} submitted successfully.`);
      navigate(`/tickets/${ticket.id}`, { replace: true });
    } catch (err) {
      setErrorMessage(extractApiErrorMessage(err, 'Unable to submit ticket.'));
      setFieldErrors(extractValidationErrors(err));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div>
      <Link
        to="/tickets"
        className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to tickets
      </Link>

      <PageHeader
        title="Create Support Ticket"
        description="Describe the issue clearly so IT support can triage and resolve it quickly."
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-card lg:col-span-2"
        >
          {errorMessage ? (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
            >
              {errorMessage}
            </div>
          ) : null}

          {isAdmin ? (
            <div>
              <label htmlFor="requesterId" className="mb-1.5 block text-xs font-medium text-slate-700">
                Requester (optional — defaults to you)
              </label>
              <select
                id="requesterId"
                value={form.requesterId}
                onChange={(e) => setForm((f) => ({ ...f, requesterId: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-500"
              >
                <option value="">Myself ({user?.fullName})</option>
                {requesters.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} ({u.employeeCode} · {u.email})
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div>
            <label htmlFor="title" className="mb-1.5 block text-xs font-medium text-slate-700">
              Ticket subject <span className="text-rose-500">*</span>
            </label>
            <input
              id="title"
              required
              minLength={5}
              maxLength={160}
              placeholder="e.g., Unable to connect to corporate VPN from Windows laptop"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500"
            />
            {fieldErrors.title ? <p className="mt-1 text-xs text-rose-600">{fieldErrors.title}</p> : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="category" className="mb-1.5 block text-xs font-medium text-slate-700">
                Category <span className="text-rose-500">*</span>
              </label>
              <select
                id="category"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-brand-500"
              >
                {TICKET_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {fieldErrors.category ? <p className="mt-1 text-xs text-rose-600">{fieldErrors.category}</p> : null}
            </div>

            <div>
              <label htmlFor="priority" className="mb-1.5 block text-xs font-medium text-slate-700">
                Priority <span className="text-rose-500">*</span>
              </label>
              <select
                id="priority"
                value={form.priority}
                onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-brand-500"
              >
                {TICKET_PRIORITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {fieldErrors.priority ? <p className="mt-1 text-xs text-rose-600">{fieldErrors.priority}</p> : null}
            </div>
          </div>

          <div>
            <label htmlFor="description" className="mb-1.5 block text-xs font-medium text-slate-700">
              Detailed description <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="description"
              required
              minLength={10}
              maxLength={5000}
              rows={6}
              placeholder="Include error messages, when the issue started, steps tried, and affected device/software."
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500"
            />
            {fieldErrors.description ? (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.description}</p>
            ) : null}
          </div>

          {assetOptions.length > 0 ? (
            <div>
              <label htmlFor="assetId" className="mb-1.5 block text-xs font-medium text-slate-700">
                Affected IT asset (optional)
              </label>
              <select
                id="assetId"
                value={form.assetId}
                onChange={(e) => setForm((f) => ({ ...f, assetId: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-brand-500"
              >
                <option value="">No specific asset</option>
                {assetOptions.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.assetTag} — {a.assetName} ({a.brand} {a.model})
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
            <Link
              to="/tickets"
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {isSubmitting ? 'Submitting...' : 'Submit Ticket'}
            </button>
          </div>
        </form>

        <aside className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Info className="h-4 w-4 text-brand-600" aria-hidden="true" />
              Priority &amp; SLA Guide
            </h2>
            <ul className="mt-3 space-y-2.5 text-xs text-slate-600">
              {TICKET_PRIORITY_OPTIONS.map((opt) => (
                <li key={opt.value} className="rounded-lg bg-slate-50 p-2.5">
                  <span className="font-semibold text-slate-800">{opt.label}:</span> {opt.hint}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-xs leading-relaxed text-slate-600">
            <p className="font-semibold text-slate-700">Amazon S3 file attachments</p>
            <p className="mt-1">
              Encrypted S3 screenshot/log uploads (≤ 10 MB with magic-byte checks and presigned downloads) arrive in <strong>Phase 6</strong>.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
