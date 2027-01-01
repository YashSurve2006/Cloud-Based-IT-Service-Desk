import { z } from 'zod';

export const SETTING_RULES = Object.freeze({
  sla_hours_critical: z.number().int().min(1).max(720),
  sla_hours_high: z.number().int().min(1).max(720),
  sla_hours_medium: z.number().int().min(1).max(720),
  sla_hours_low: z.number().int().min(1).max(720),
  ticket_reopen_window_days: z.number().int().min(0).max(90),
  allow_technician_self_assign: z.boolean(),
  max_attachment_size_mb: z.number().int().min(1).max(25),
  max_attachments_per_ticket: z.number().int().min(1).max(50),
  sns_notifications_enabled: z.boolean(),
  organization_name: z.string().trim().min(2).max(120),
  incident_auto_alert_severity: z.enum(['HIGH', 'CRITICAL']),
  support_contact_email: z.string().trim().email().max(190),
});

export const updateSettingsSchema = {
  body: z
    .object({
      settings: z
        .array(
          z
            .object({
              key: z.string().trim().min(1).max(80),
              value: z.union([z.string(), z.number(), z.boolean()]),
            })
            .strict()
        )
        .min(1, 'Provide at least one setting to update.')
        .max(25),
    })
    .strict(),
};
