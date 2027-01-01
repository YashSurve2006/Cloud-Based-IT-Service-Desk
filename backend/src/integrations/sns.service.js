import { PublishCommand, SNSClient } from '@aws-sdk/client-sns';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

const EMAIL_WORTHY_EVENTS = new Set([
  'TICKET_CREATED',
  'TICKET_ASSIGNED',
  'TICKET_RESOLVED',
  'TICKET_REOPENED',
  'CRITICAL_INCIDENT',
  'INCIDENT_ALERT',
  'INCIDENT_ASSIGNED',
  'INCIDENT_ESCALATED',
  'INCIDENT_RESOLVED',
]);

// Lightweight in-memory dedup window (5 min) prevents duplicate email bursts on retries
const recentEventKeys = new Map();
const DEDUP_TTL_MS = 5 * 60 * 1000;

let snsClient = null;

function pruneDedupCache() {
  const now = Date.now();
  for (const [k, ts] of recentEventKeys.entries()) {
    if (now - ts > DEDUP_TTL_MS) recentEventKeys.delete(k);
  }
}

export function isSnsConfigured() {
  return Boolean(env.AWS_SNS_ENABLED && env.AWS_REGION && (env.AWS_SNS_TOPIC_ARN || env.AWS_SNS_CRITICAL_TOPIC_ARN));
}

export async function publishNotificationEvent(
  { eventType, subject, message, entityType, entityId, isCritical = false, dedupKey = null },
  options = {}
) {
  const enabled = options.enabled ?? env.AWS_SNS_ENABLED;
  const snsEnabledBySetting = options.settingEnabled ?? true;

  if (!enabled || !snsEnabledBySetting) {
    return { published: false, reason: 'SNS_DISABLED', messageId: null };
  }

  if (!EMAIL_WORTHY_EVENTS.has(eventType)) {
    return { published: false, reason: 'EVENT_EXCLUDED', messageId: null };
  }

  const topicArn = isCritical
    ? options.criticalTopicArn || env.AWS_SNS_CRITICAL_TOPIC_ARN || env.AWS_SNS_TOPIC_ARN
    : options.topicArn || env.AWS_SNS_TOPIC_ARN;

  if (!topicArn) {
    logger.warn({ eventType, entityType, entityId }, 'SNS enabled but no topic ARN configured; skipped publish');
    return { published: false, reason: 'MISSING_TOPIC_ARN', messageId: null };
  }

  pruneDedupCache();
  const resolvedDedupKey = dedupKey || `${eventType}:${entityType || ''}:${entityId || ''}`;
  if (recentEventKeys.has(resolvedDedupKey)) {
    return { published: false, reason: 'DUPLICATE_SUPPRESSED', messageId: null };
  }

  try {
    const client = options.client || snsClient || (snsClient = new SNSClient({ region: env.AWS_REGION }));
    const res = await client.send(
      new PublishCommand({
        TopicArn: topicArn,
        Subject: String(subject || `CloudDesk ITSM: ${eventType}`).slice(0, 100),
        Message: String(message || '').slice(0, 4000),
        MessageAttributes: {
          eventType: { DataType: 'String', StringValue: eventType },
          entityType: { DataType: 'String', StringValue: String(entityType || 'SYSTEM') },
        },
      })
    );

    const messageId = res?.MessageId || null;
    if (messageId) {
      recentEventKeys.set(resolvedDedupKey, Date.now());
      logger.info({ eventType, entityType, entityId, snsMessageId: messageId }, 'Published SNS event');
      return { published: true, reason: 'PUBLISHED', messageId };
    }
    return { published: false, reason: 'NO_MESSAGE_ID', messageId: null };
  } catch (err) {
    // Log safely without exposing secrets, credentials, or sensitive user fields
    logger.warn(
      { eventType, entityType, entityId, errName: err?.name, errCode: err?.Code || err?.code },
      'SNS publish failed; primary workflow unaffected'
    );
    return { published: false, reason: 'PUBLISH_FAILED', messageId: null };
  }
}

export function __clearSnsDedupCacheForTests() {
  recentEventKeys.clear();
}
