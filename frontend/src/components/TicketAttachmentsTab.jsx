import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, FileText, Image as ImageIcon, Trash2, UploadCloud } from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';
import { ErrorState } from './ErrorState';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import {
  deleteAttachment,
  downloadAttachment,
  listAttachments,
  uploadAttachment,
} from '../services/attachmentService';
import { ROLES, TICKET_STATUSES } from '../utils/constants';
import { extractApiErrorMessage, formatDateTime, formatFileSize } from '../utils/formatters';

const ALLOWED_EXTS = ['.pdf', '.png', '.jpg', '.jpeg', '.txt'];
const ALLOWED_MIMES = ['application/pdf', 'image/png', 'image/jpeg', 'text/plain'];
const MAX_BYTES = 10 * 1024 * 1024;

function validateClientFile(file) {
  if (!file) return 'No file selected.';
  const lower = file.name.toLowerCase();
  const hasAllowedExt = ALLOWED_EXTS.some((ext) => lower.endsWith(ext));
  if (!hasAllowedExt) {
    return 'Unsupported file type. Allowed formats: PDF, PNG, JPG/JPEG, and TXT.';
  }
  if (file.type && !ALLOWED_MIMES.includes(file.type.toLowerCase())) {
    return `Unsupported MIME type (${file.type}). Allowed: PDF, PNG, JPG/JPEG, TXT.`;
  }
  if (file.size === 0) return 'Selected file is empty.';
  if (file.size > MAX_BYTES) return 'File exceeds the 10 MB upload limit.';
  return null;
}

export function TicketAttachmentsTab({ ticketId, ticketStatus, onCountChange }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const fileInputRef = useRef(null);

  const [attachments, setAttachments] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [validationError, setValidationError] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const items = await listAttachments(ticketId);
      setAttachments(items);
      if (onCountChange) onCountChange(items.length);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Unable to load attachments.'));
    } finally {
      setIsLoading(false);
    }
  }, [ticketId, onCountChange]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleFileSelected(file) {
    setValidationError('');
    const errMsg = validateClientFile(file);
    if (errMsg) {
      setValidationError(errMsg);
      return;
    }

    setUploadProgress(0);
    try {
      await uploadAttachment(ticketId, file, setUploadProgress);
      toast.success(`Uploaded "${file.name}".`);
      await load();
    } catch (err) {
      const msg = extractApiErrorMessage(err, 'Upload failed.');
      setValidationError(msg);
      toast.error(msg);
    } finally {
      setUploadProgress(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleDownload(item) {
    try {
      await downloadAttachment(ticketId, item);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Could not download attachment.'));
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteAttachment(ticketId, deleteTarget.id);
      toast.info(`Deleted "${deleteTarget.originalName}".`);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Could not delete attachment.'));
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Drag-and-drop Upload Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const dropped = e.dataTransfer?.files?.[0];
          if (dropped) handleFileSelected(dropped);
        }}
        className={`rounded-xl border-2 border-dashed p-6 text-center transition ${
          isDragging
            ? 'border-brand-500 bg-brand-50'
            : 'border-slate-300 bg-slate-50/70 hover:border-slate-400'
        }`}
      >
        <UploadCloud className="mx-auto mb-2 h-7 w-7 text-brand-600" aria-hidden="true" />
        <p className="text-sm font-medium text-slate-800">
          Drag and drop a file here, or{' '}
          <button
            type="button"
            disabled={uploadProgress !== null}
            onClick={() => fileInputRef.current?.click()}
            className="font-semibold text-brand-700 hover:underline disabled:opacity-50"
          >
            browse files
          </button>
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Allowed: PDF, PNG, JPG/JPEG, TXT · Max 10 MB per file · Stored privately with integrity verification.
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.txt"
          aria-label="Upload attachment file"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFileSelected(file);
          }}
        />

        {uploadProgress !== null ? (
          <div className="mx-auto mt-4 max-w-xs">
            <div className="h-2 overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full bg-brand-600 transition-all"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
            <p className="mt-1 text-xs font-medium text-brand-700 tabular-nums">
              Uploading... {uploadProgress}%
            </p>
          </div>
        ) : null}

        {validationError ? (
          <p role="alert" className="mt-3 text-xs font-medium text-rose-600">
            {validationError}
          </p>
        ) : null}
      </div>

      {/* Attachment List */}
      {isLoading ? (
        <div className="space-y-2">
          <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
          <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
        </div>
      ) : error ? (
        <ErrorState title="Could not load attachments" message={error} onRetry={load} />
      ) : attachments.length === 0 ? (
        <p className="py-6 text-center text-xs text-slate-500">
          No files attached to this ticket yet.
        </p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
          {attachments.map((item) => {
            const isImage = item.mimeType?.startsWith('image/');
            const Icon = isImage ? ImageIcon : FileText;
            const canDelete =
              user?.roleCode === ROLES.ADMIN ||
              (item.uploadedBy?.id === user?.id && ticketStatus !== TICKET_STATUSES.CLOSED);

            return (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">{item.originalName}</p>
                    <p className="mt-0.5 text-slate-500">
                      {formatFileSize(item.fileSizeBytes)} · {item.mimeType} ·{' '}
                      <span className="uppercase">{item.storageProvider}</span> · Uploaded by{' '}
                      {item.uploadedBy?.fullName} on {formatDateTime(item.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleDownload(item)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </button>
                  {canDelete ? (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      aria-label={`Delete ${item.originalName}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        isSubmitting={isDeleting}
        title="Delete Attachment"
        confirmLabel="Delete"
        message={`Permanently delete "${deleteTarget?.originalName}" from this ticket?`}
      />
    </div>
  );
}
