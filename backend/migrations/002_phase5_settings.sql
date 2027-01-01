-- ==============================================================================
-- Migration: 002_phase5_settings.sql
-- Purpose:   Add Phase 5 incident & organization preference settings (non-destructive)
-- ==============================================================================

INSERT IGNORE INTO system_settings (setting_key, setting_value, value_type, description)
VALUES
  (
    'incident_auto_alert_severity',
    'CRITICAL',
    'STRING',
    'Minimum incident severity (HIGH or CRITICAL) that automatically alerts all active administrators.'
  ),
  (
    'support_contact_email',
    'it-support@company.local',
    'STRING',
    'Primary IT Service Desk contact email displayed to employees.'
  );
