import { axiosClient } from './axiosClient';

export async function listAttachments(ticketId) {
  const res = await axiosClient.get(`/tickets/${ticketId}/attachments`);
  return res.data?.data?.attachments || [];
}

export async function uploadAttachment(ticketId, file, onProgress) {
  const formData = new FormData();
  formData.append('file', file);

  const res = await axiosClient.post(`/tickets/${ticketId}/attachments`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: (evt) => {
      if (onProgress && evt.total) {
        onProgress(Math.round((evt.loaded * 100) / evt.total));
      }
    },
  });
  return res.data?.data?.attachment;
}

export async function downloadAttachment(ticketId, attachment) {
  const res = await axiosClient.get(`/tickets/${ticketId}/attachments/${attachment.id}/download`, {
    responseType: 'blob',
  });

  const contentType = res.headers?.['content-type'] || '';
  // S3 provider responds with JSON containing short-lived presigned URL
  if (contentType.includes('application/json')) {
    const text = await res.data.text();
    const parsed = JSON.parse(text);
    const url = parsed?.data?.downloadUrl;
    if (url) {
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }
  }

  // Local provider streams private file bytes with Bearer authorization
  const blobUrl = URL.createObjectURL(res.data);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = attachment.originalName || 'attachment';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}

export async function deleteAttachment(ticketId, attachmentId) {
  const res = await axiosClient.delete(`/tickets/${ticketId}/attachments/${attachmentId}`);
  return res.data?.data;
}
