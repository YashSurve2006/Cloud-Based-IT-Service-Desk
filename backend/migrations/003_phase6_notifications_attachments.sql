-- ==============================================================================
-- Migration: 003_phase6_notifications_attachments.sql
-- Purpose:   Backward-compatible Phase 6 support for local/S3 storage tracking
--            and duplicate-safe notification lookup index.
-- ==============================================================================

ALTER TABLE ticket_attachments
  ADD COLUMN storage_provider ENUM('local','s3') NOT NULL DEFAULT 's3' AFTER uploaded_by;

CREATE INDEX idx_notif_dedup
  ON notifications (user_id, type, entity_type, entity_id, created_at);
