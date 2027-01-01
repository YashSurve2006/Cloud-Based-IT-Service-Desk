import { describe, expect, it } from 'vitest';
import { normalizeEnv } from '../src/config/env.js';

describe('AWS environment variable normalization', () => {
  it('maps legacy S3/SNS variable names when canonical AWS_* keys are absent', () => {
    const result = normalizeEnv({
      S3_ENABLED: 'true',
      S3_BUCKET_NAME: 'legacy-bucket',
      SNS_ENABLED: 'true',
      SNS_TICKET_TOPIC_ARN: 'arn:aws:sns:ap-southeast-2:123456789012:tickets',
      SNS_CRITICAL_TOPIC_ARN: 'arn:aws:sns:ap-southeast-2:123456789012:critical',
    });

    expect(result.AWS_S3_ENABLED).toBe('true');
    expect(result.AWS_S3_BUCKET).toBe('legacy-bucket');
    expect(result.AWS_SNS_ENABLED).toBe('true');
    expect(result.AWS_SNS_TOPIC_ARN).toBe('arn:aws:sns:ap-southeast-2:123456789012:tickets');
    expect(result.AWS_SNS_CRITICAL_TOPIC_ARN).toBe('arn:aws:sns:ap-southeast-2:123456789012:critical');
  });

  it('prefers canonical AWS_* variables over legacy aliases', () => {
    const result = normalizeEnv({
      AWS_S3_ENABLED: 'false',
      S3_ENABLED: 'true',
      AWS_S3_BUCKET: 'canonical-bucket',
      S3_BUCKET_NAME: 'legacy-bucket',
      AWS_SNS_ENABLED: 'false',
      SNS_ENABLED: 'true',
      AWS_SNS_TOPIC_ARN: 'arn:aws:sns:ap-southeast-2:123456789012:canonical',
      SNS_TICKET_TOPIC_ARN: 'arn:aws:sns:ap-southeast-2:123456789012:legacy',
    });

    expect(result.AWS_S3_ENABLED).toBe('false');
    expect(result.AWS_S3_BUCKET).toBe('canonical-bucket');
    expect(result.AWS_SNS_ENABLED).toBe('false');
    expect(result.AWS_SNS_TOPIC_ARN).toBe('arn:aws:sns:ap-southeast-2:123456789012:canonical');
  });
});
