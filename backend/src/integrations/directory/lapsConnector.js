import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';

export function getLapsConnectorStatus() {
  const liveConfigured = Boolean(env.LAPS_CONNECTOR_ENABLED && env.LAPS_CONNECTOR_ENDPOINT);
  const simulationAllowed = env.NODE_ENV !== 'production' && env.AD_DEV_SIMULATION_MODE;
  return {
    liveConfigured,
    simulationAllowed,
    mode: liveConfigured ? 'LIVE_LAPS' : simulationAllowed ? 'DEV_SIMULATION' : 'UNAVAILABLE',
  };
}

/**
 * Windows LAPS operations are strictly isolated from AD employee password
 * resets. LAPS secrets are NEVER written to MySQL or logs.
 */
export async function executeLapsOperation({ operation, hostname, allowSimulation = false }) {
  const status = getLapsConnectorStatus();

  if (status.liveConfigured) {
    logger.warn({ operation }, 'Live Windows LAPS connector requires host-specific Graph/AD LAPS transport');
    return {
      status: 'UNAVAILABLE',
      connectorMode: 'LIVE_LAPS',
      ephemeralPassword: null,
      expiresInSeconds: 0,
      message: 'Live Windows LAPS connector endpoint is not attached to a domain-joined agent yet.',
    };
  }

  if (allowSimulation && status.simulationAllowed) {
    const fakePreview = `SIM-${crypto.randomBytes(6).toString('base64url')}`;
    return {
      status: 'SIMULATED',
      connectorMode: 'DEV_SIMULATION',
      ephemeralPassword: operation === 'LAPS_PASSWORD_VIEW' ? fakePreview : null,
      expiresInSeconds: operation === 'LAPS_PASSWORD_VIEW' ? 30 : 0,
      rotatedAt: operation === 'LAPS_PASSWORD_ROTATE' ? new Date().toISOString() : null,
      message: `DEVELOPMENT SIMULATION ONLY — No real Windows LAPS secret for ${hostname || 'device'} was accessed or rotated.`,
    };
  }

  return {
    status: 'UNAVAILABLE',
    connectorMode: 'UNAVAILABLE',
    ephemeralPassword: null,
    expiresInSeconds: 0,
    message:
      'Windows LAPS integration is not configured on this server. Configure LAPS_CONNECTOR_ENABLED with a least-privilege endpoint connector to retrieve or rotate local admin credentials.',
  };
}
