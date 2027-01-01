import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';

export function generateTemporaryPassword(length = 16) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%^&*-_';
  const all = upper + lower + digits + symbols;

  const chars = [
    upper[crypto.randomInt(0, upper.length)],
    lower[crypto.randomInt(0, lower.length)],
    digits[crypto.randomInt(0, digits.length)],
    symbols[crypto.randomInt(0, symbols.length)],
  ];
  while (chars.length < Math.max(length, 12)) {
    chars.push(all[crypto.randomInt(0, all.length)]);
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export function getAdConnectorStatus() {
  const liveConfigured = Boolean(
    env.AD_CONNECTOR_ENABLED && env.AD_DOMAIN && env.AD_LDAP_URL && env.AD_SERVICE_ACCOUNT
  );
  const simulationAllowed = env.NODE_ENV !== 'production' && env.AD_DEV_SIMULATION_MODE;
  return {
    liveConfigured,
    simulationAllowed,
    domain: env.AD_DOMAIN || null,
    mode: liveConfigured ? 'LIVE_AD' : simulationAllowed ? 'DEV_SIMULATION' : 'UNAVAILABLE',
  };
}

/**
 * Adapter boundary for on-premises Active Directory operations (e.g. a
 * restricted PowerShell/WinRM bridge or LDAPS service account). Never
 * fabricates live success when unconfigured, and never logs passwords.
 */
export async function executeAdOperation({
  operation,
  adUsername,
  forceChangeNextLogin = true,
  allowSimulation = false,
}) {
  const status = getAdConnectorStatus();

  if (status.liveConfigured) {
    logger.warn(
      { operation, domain: status.domain },
      'Live AD connector endpoint requires host-specific WinRM/LDAPS transport plugin'
    );
    return {
      status: 'UNAVAILABLE',
      connectorMode: 'LIVE_AD',
      temporaryPassword: null,
      message:
        'Live Active Directory connector is configured in env, but no WinRM/LDAPS bridge agent is attached to this host yet.',
    };
  }

  if (allowSimulation && status.simulationAllowed) {
    const tempPassword = operation === 'AD_PASSWORD_RESET' ? generateTemporaryPassword(16) : null;
    logger.info({ operation, mode: 'DEV_SIMULATION' }, 'Executed development-only AD simulation');
    return {
      status: 'SIMULATED',
      connectorMode: 'DEV_SIMULATION',
      temporaryPassword: tempPassword,
      forceChangeNextLogin: operation === 'AD_PASSWORD_RESET' ? forceChangeNextLogin : false,
      message: `DEVELOPMENT SIMULATION ONLY — No real Active Directory account (${adUsername || 'local'}) was modified.`,
    };
  }

  return {
    status: 'UNAVAILABLE',
    connectorMode: 'UNAVAILABLE',
    temporaryPassword: null,
    message:
      'Active Directory integration is not configured on this server. Configure AD_CONNECTOR_ENABLED with a least-privilege service account, or explicitly enable development-only simulation mode (AD_DEV_SIMULATION_MODE=true) in non-production environments.',
  };
}

export async function syncActiveDirectoryUsers() {
  const status = getAdConnectorStatus();
  if (!status.liveConfigured) {
    return {
      synced: false,
      status: 'NOT_CONFIGURED',
      syncedCount: 0,
      message:
        'On-premises Active Directory connector is not configured. Directory records remain locally managed.',
    };
  }
  return {
    synced: false,
    status: 'FAILED',
    syncedCount: 0,
    message: 'Attach a domain-joined PowerShell/LDAPS bridge agent to execute live AD synchronization.',
  };
}
