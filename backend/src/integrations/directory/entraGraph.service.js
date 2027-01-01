import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';

export function getEntraGraphStatus() {
  const liveConfigured = Boolean(
    env.ENTRA_GRAPH_ENABLED && env.ENTRA_TENANT_ID && env.ENTRA_CLIENT_ID && env.ENTRA_CLIENT_SECRET
  );
  return {
    liveConfigured,
    tenantConfigured: Boolean(env.ENTRA_TENANT_ID),
    mode: liveConfigured ? 'LIVE_ENTRA' : 'NOT_CONFIGURED',
  };
}

async function fetchGraphAccessToken() {
  const url = `https://login.microsoftonline.com/${encodeURIComponent(env.ENTRA_TENANT_ID)}/oauth2/v2.0/token`;
  const body = new URLSearchParams({
    client_id: env.ENTRA_CLIENT_ID,
    client_secret: env.ENTRA_CLIENT_SECRET,
    scope: 'https://graph.microsoft.com/.default',
    grant_type: 'client_credentials',
  });
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  if (!res.ok) {
    throw new Error(`Microsoft Entra token endpoint returned HTTP ${res.status}`);
  }
  const data = await res.json();
  return data.access_token;
}

export async function syncEntraDirectory() {
  const status = getEntraGraphStatus();
  if (!status.liveConfigured) {
    return {
      synced: false,
      status: 'NOT_CONFIGURED',
      syncedUsers: 0,
      syncedSkus: 0,
      message:
        'Microsoft Entra ID / Graph credentials are not configured. Profiles and M365 license records remain locally managed.',
    };
  }

  try {
    const token = await fetchGraphAccessToken();
    const [usersRes, skusRes] = await Promise.all([
      fetch('https://graph.microsoft.com/v1.0/users?$top=50&$select=id,displayName,userPrincipalName,accountEnabled,department,jobTitle', {
        headers: { Authorization: `Bearer ${token}` },
      }),
      fetch('https://graph.microsoft.com/v1.0/subscribedSkus', {
        headers: { Authorization: `Bearer ${token}` },
      }),
    ]);

    if (!usersRes.ok || !skusRes.ok) {
      throw new Error(`Microsoft Graph returned HTTP ${usersRes.status}/${skusRes.status}`);
    }

    const usersPayload = await usersRes.json();
    const skusPayload = await skusRes.json();
    return {
      synced: true,
      status: 'SUCCESS',
      users: usersPayload.value || [],
      skus: skusPayload.value || [],
      syncedUsers: (usersPayload.value || []).length,
      syncedSkus: (skusPayload.value || []).length,
      message: `Retrieved ${(usersPayload.value || []).length} user(s) and ${(skusPayload.value || []).length} SKU(s) from Microsoft Graph.`,
    };
  } catch (err) {
    logger.warn({ errName: err?.name }, 'Microsoft Graph synchronization failed');
    return {
      synced: false,
      status: 'FAILED',
      syncedUsers: 0,
      syncedSkus: 0,
      message: `Microsoft Graph sync failed: ${err?.message || 'Unknown error'}.`,
    };
  }
}

export async function assignGraphLicense({ entraObjectId, skuId, action = 'ASSIGN' }) {
  const status = getEntraGraphStatus();
  if (!status.liveConfigured || !entraObjectId || !skuId) {
    return {
      executed: false,
      mode: 'LOCAL_MANAGED',
      message: status.liveConfigured
        ? 'Employee lacks an Entra Object ID or SKU mapping; recorded locally only.'
        : 'Microsoft Graph is not configured; license assignment saved as locally managed only.',
    };
  }
  try {
    const token = await fetchGraphAccessToken();
    const body =
      action === 'REVOKE'
        ? { addLicenses: [], removeLicenses: [skuId] }
        : { addLicenses: [{ skuId, disabledPlans: [] }], removeLicenses: [] };
    const res = await fetch(
      `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(entraObjectId)}/assignLicense`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    );
    if (!res.ok) {
      throw new Error(`Graph assignLicense failed with HTTP ${res.status}`);
    }
    return { executed: true, mode: 'MICROSOFT_GRAPH', message: 'License updated in Microsoft Entra ID.' };
  } catch (err) {
    logger.warn({ errName: err?.name, action }, 'Microsoft Graph license change failed');
    return { executed: false, mode: 'ERROR', message: err?.message || 'Microsoft Graph call failed.' };
  }
}
