-- ==============================================================================
-- Migration: 004_phase7_enterprise_it_management.sql
-- Purpose:   Additive, backward-compatible Phase 7 schema for enterprise IT
--            asset endpoints, employee directory/AD profiles, password reset
--            audit, software catalog/assignments, M365 licensing, maintenance
--            history, and Windows LAPS metadata. Zero destructive changes.
-- ==============================================================================

-- 1. Extend existing assets table with enterprise categories and endpoint fields
ALTER TABLE assets
  MODIFY COLUMN category ENUM(
    'LAPTOP',
    'DESKTOP',
    'WORKSTATION',
    'MONITOR',
    'KEYBOARD',
    'MOUSE',
    'PRINTER',
    'SERVER',
    'NETWORKING',
    'MOBILE',
    'PERIPHERAL'
  ) NOT NULL,
  ADD COLUMN hostname VARCHAR(120) NULL AFTER asset_name,
  ADD COLUMN manufacturer VARCHAR(80) NULL AFTER brand,
  ADD COLUMN vendor VARCHAR(120) NULL AFTER warranty_expiry,
  ADD COLUMN purchase_cost DECIMAL(12,2) NULL AFTER purchase_date,
  ADD COLUMN department VARCHAR(100) NULL AFTER location,
  ADD COLUMN last_seen_at DATETIME NULL AFTER department,
  ADD KEY idx_assets_hostname (hostname),
  ADD KEY idx_assets_department (department);

-- 2. Extend asset_assignments with handover/transfer tracking
ALTER TABLE asset_assignments
  ADD COLUMN handover_number VARCHAR(30) NULL AFTER id,
  ADD COLUMN accessories TEXT NULL AFTER condition_in,
  ADD COLUMN department_at_assign VARCHAR(100) NULL AFTER accessories,
  ADD COLUMN handover_status ENUM('ACTIVE','RETURNED','TRANSFERRED','DAMAGED') NOT NULL DEFAULT 'ACTIVE' AFTER department_at_assign,
  ADD KEY idx_aa_handover_number (handover_number);

-- 3. Hardware specifications (1:1 with assets)
CREATE TABLE IF NOT EXISTS asset_hardware_specs (
  asset_id BIGINT UNSIGNED NOT NULL,
  processor VARCHAR(160) NULL,
  ram VARCHAR(60) NULL,
  storage_capacity VARCHAR(60) NULL,
  storage_type VARCHAR(40) NULL,
  graphics_card VARCHAR(120) NULL,
  motherboard VARCHAR(120) NULL,
  mac_address VARCHAR(40) NULL,
  ip_address VARCHAR(45) NULL,
  bios_version VARCHAR(80) NULL,
  device_architecture VARCHAR(40) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (asset_id),
  CONSTRAINT fk_ahs_asset
    FOREIGN KEY (asset_id) REFERENCES assets (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Operating system details (1:1 with assets — masked product key only!)
CREATE TABLE IF NOT EXISTS asset_os_info (
  asset_id BIGINT UNSIGNED NOT NULL,
  operating_system VARCHAR(100) NULL,
  windows_edition VARCHAR(80) NULL,
  windows_version VARCHAR(60) NULL,
  os_build VARCHAR(60) NULL,
  product_key_status ENUM('UNKNOWN','OEM_EMBEDDED','VOLUME_LICENSE','RETAIL','UNLICENSED') NOT NULL DEFAULT 'UNKNOWN',
  product_key_masked VARCHAR(30) NULL,
  activation_status ENUM('UNKNOWN','ACTIVATED','PENDING','EXPIRED','UNLICENSED') NOT NULL DEFAULT 'UNKNOWN',
  os_install_date DATE NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (asset_id),
  KEY idx_aos_os (operating_system),
  CONSTRAINT fk_aos_asset
    FOREIGN KEY (asset_id) REFERENCES assets (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Network information (1:1 with assets)
CREATE TABLE IF NOT EXISTS asset_network_info (
  asset_id BIGINT UNSIGNED NOT NULL,
  hostname VARCHAR(120) NULL,
  domain_name VARCHAR(120) NULL,
  ip_address VARCHAR(45) NULL,
  mac_address VARCHAR(40) NULL,
  dns_server VARCHAR(120) NULL,
  gateway VARCHAR(45) NULL,
  network_adapter VARCHAR(150) NULL,
  connection_type ENUM('UNKNOWN','ETHERNET','WIFI','BOTH','CELLULAR') NOT NULL DEFAULT 'UNKNOWN',
  vpn_status ENUM('UNKNOWN','CONNECTED','DISCONNECTED','NOT_CONFIGURED') NOT NULL DEFAULT 'UNKNOWN',
  last_network_check DATETIME NULL,
  last_device_checkin DATETIME NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (asset_id),
  KEY idx_ani_ip (ip_address),
  KEY idx_ani_mac (mac_address),
  CONSTRAINT fk_ani_asset
    FOREIGN KEY (asset_id) REFERENCES assets (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Endpoint security & Windows LAPS metadata (ZERO LAPS passwords stored!)
CREATE TABLE IF NOT EXISTS asset_security_info (
  asset_id BIGINT UNSIGNED NOT NULL,
  local_admin_account VARCHAR(80) NULL,
  local_admin_status ENUM('UNKNOWN','ENABLED','DISABLED','NOT_MANAGED') NOT NULL DEFAULT 'UNKNOWN',
  laps_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  laps_management_status ENUM('NOT_CONFIGURED','MANAGED_LOCAL','MANAGED_AD','MANAGED_ENTRA','ERROR') NOT NULL DEFAULT 'NOT_CONFIGURED',
  laps_last_rotated_at DATETIME NULL,
  laps_password_expiry DATETIME NULL,
  bitlocker_status ENUM('UNKNOWN','ENCRYPTED','NOT_ENCRYPTED','SUSPENDED') NOT NULL DEFAULT 'UNKNOWN',
  antivirus_status ENUM('UNKNOWN','HEALTHY','OUTDATED','DISABLED') NOT NULL DEFAULT 'UNKNOWN',
  compliance_status ENUM('UNKNOWN','COMPLIANT','NON_COMPLIANT','GRACE_PERIOD') NOT NULL DEFAULT 'UNKNOWN',
  laps_authorized_roles VARCHAR(100) NOT NULL DEFAULT 'ADMIN',
  notes TEXT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (asset_id),
  CONSTRAINT fk_asi_asset
    FOREIGN KEY (asset_id) REFERENCES assets (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Device maintenance history
CREATE TABLE IF NOT EXISTS asset_maintenance_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  asset_id BIGINT UNSIGNED NOT NULL,
  performed_by BIGINT UNSIGNED NOT NULL,
  maintenance_type ENUM('PREVENTIVE','REPAIR','UPGRADE','WARRANTY_CLAIM','INSPECTION','RETIREMENT','TRANSFER') NOT NULL,
  summary VARCHAR(200) NOT NULL,
  details TEXT NULL,
  vendor VARCHAR(120) NULL,
  cost DECIMAL(12,2) NULL,
  performed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  next_due_date DATE NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_amh_asset_date (asset_id, performed_at),
  CONSTRAINT fk_amh_asset
    FOREIGN KEY (asset_id) REFERENCES assets (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_amh_performed_by
    FOREIGN KEY (performed_by) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Employee Directory & Active Directory / Entra ID profile (1:1 with users)
CREATE TABLE IF NOT EXISTS employee_directory_profiles (
  user_id BIGINT UNSIGNED NOT NULL,
  designation VARCHAR(120) NULL,
  manager_id BIGINT UNSIGNED NULL,
  office_location VARCHAR(120) NULL,
  employment_status ENUM('ACTIVE','ON_LEAVE','TERMINATED','CONTRACTOR') NOT NULL DEFAULT 'ACTIVE',
  joining_date DATE NULL,
  ad_username VARCHAR(100) NULL,
  upn VARCHAR(190) NULL,
  domain_name VARCHAR(120) NULL,
  organizational_unit VARCHAR(255) NULL,
  ad_account_status ENUM('MANAGED_LOCAL','ACTIVE','DISABLED','LOCKED','EXPIRED') NOT NULL DEFAULT 'MANAGED_LOCAL',
  ad_account_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ad_account_locked BOOLEAN NOT NULL DEFAULT FALSE,
  ad_last_login_at DATETIME NULL,
  ad_password_last_changed DATETIME NULL,
  ad_password_expiry DATETIME NULL,
  ad_groups_json JSON NULL,
  entra_object_id VARCHAR(80) NULL,
  source_mode ENUM('LOCAL_MANAGED','ACTIVE_DIRECTORY','ENTRA_ID') NOT NULL DEFAULT 'LOCAL_MANAGED',
  last_directory_sync_at DATETIME NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  UNIQUE KEY uq_edp_ad_username (ad_username),
  KEY idx_edp_manager (manager_id),
  KEY idx_edp_ad_status (ad_account_enabled, ad_account_locked),
  CONSTRAINT fk_edp_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_edp_manager
    FOREIGN KEY (manager_id) REFERENCES users (id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Directory integration configuration (non-secret references only!)
CREATE TABLE IF NOT EXISTS directory_integrations (
  id TINYINT UNSIGNED NOT NULL AUTO_INCREMENT,
  provider ENUM('ACTIVE_DIRECTORY','ENTRA_ID','WINDOWS_LAPS') NOT NULL,
  display_name VARCHAR(100) NOT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  endpoint_or_domain VARCHAR(190) NULL,
  tenant_or_base_dn VARCHAR(255) NULL,
  service_account_ref VARCHAR(160) NULL,
  sync_interval_minutes INT UNSIGNED NOT NULL DEFAULT 60,
  allow_tech_password_reset BOOLEAN NOT NULL DEFAULT TRUE,
  allow_tech_account_unlock BOOLEAN NOT NULL DEFAULT TRUE,
  allow_tech_laps_access BOOLEAN NOT NULL DEFAULT FALSE,
  last_sync_at DATETIME NULL,
  last_sync_status ENUM('NEVER','SUCCESS','FAILED','NOT_CONFIGURED') NOT NULL DEFAULT 'NOT_CONFIGURED',
  last_sync_message VARCHAR(300) NULL,
  updated_by BIGINT UNSIGNED NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_dir_int_provider (provider),
  CONSTRAINT fk_dir_int_updated_by
    FOREIGN KEY (updated_by) REFERENCES users (id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO directory_integrations
  (provider, display_name, is_enabled, service_account_ref, allow_tech_password_reset, allow_tech_account_unlock, allow_tech_laps_access, last_sync_status, last_sync_message)
VALUES
  ('ACTIVE_DIRECTORY', 'On-Premises Active Directory', FALSE, 'ENV:AD_SERVICE_ACCOUNT', TRUE, TRUE, FALSE, 'NOT_CONFIGURED', 'No live domain connector configured; directory records are locally managed.'),
  ('ENTRA_ID', 'Microsoft Entra ID / Graph', FALSE, 'ENV:ENTRA_CLIENT_ID', TRUE, TRUE, FALSE, 'NOT_CONFIGURED', 'No Microsoft Graph credentials configured; licensing & profiles are locally managed.'),
  ('WINDOWS_LAPS', 'Windows LAPS Endpoint Security', FALSE, 'ENV:LAPS_CONNECTOR_ENDPOINT', FALSE, FALSE, FALSE, 'NOT_CONFIGURED', 'No live Windows LAPS connector configured.');

-- 10. Password reset, account unlock & LAPS operation audit (ZERO passwords stored!)
CREATE TABLE IF NOT EXISTS password_reset_audit (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  target_user_id BIGINT UNSIGNED NULL,
  target_asset_id BIGINT UNSIGNED NULL,
  performed_by BIGINT UNSIGNED NOT NULL,
  operation_type ENUM(
    'AD_PASSWORD_RESET',
    'AD_ACCOUNT_UNLOCK',
    'AD_ACCOUNT_ENABLE',
    'AD_ACCOUNT_DISABLE',
    'LAPS_PASSWORD_VIEW',
    'LAPS_PASSWORD_ROTATE'
  ) NOT NULL,
  connector_mode ENUM('LIVE_AD','LIVE_ENTRA','LIVE_LAPS','DEV_SIMULATION','UNAVAILABLE') NOT NULL,
  execution_status ENUM('SUCCESS','FAILED','UNAVAILABLE','SIMULATED') NOT NULL,
  force_change_next_login BOOLEAN NOT NULL DEFAULT FALSE,
  reason VARCHAR(300) NULL,
  result_message VARCHAR(300) NULL,
  ip_address VARCHAR(45) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_pra_target_user (target_user_id, created_at),
  KEY idx_pra_target_asset (target_asset_id, created_at),
  KEY idx_pra_actor (performed_by, created_at),
  CONSTRAINT fk_pra_target_user
    FOREIGN KEY (target_user_id) REFERENCES users (id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_pra_target_asset
    FOREIGN KEY (target_asset_id) REFERENCES assets (id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_pra_actor
    FOREIGN KEY (performed_by) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Software catalog (masked key ref only!)
CREATE TABLE IF NOT EXISTS software_products (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  software_name VARCHAR(150) NOT NULL,
  publisher VARCHAR(120) NOT NULL,
  version VARCHAR(60) NULL,
  edition VARCHAR(80) NULL,
  category ENUM('OFFICE_SUITE','PRODUCTIVITY','DESIGN_CAD','SECURITY_AV','VPN','ENTERPRISE_APP','DEV_TOOLS','OTHER') NOT NULL DEFAULT 'OTHER',
  license_type ENUM('PER_USER','PER_DEVICE','SUBSCRIPTION','PERPETUAL','VOLUME','OPEN_SOURCE') NOT NULL DEFAULT 'SUBSCRIPTION',
  license_key_masked VARCHAR(60) NULL,
  total_licenses INT UNSIGNED NOT NULL DEFAULT 0,
  purchase_date DATE NULL,
  expiry_date DATE NULL,
  renewal_date DATE NULL,
  vendor VARCHAR(120) NULL,
  cost_per_license DECIMAL(10,2) NULL,
  license_status ENUM('ACTIVE','EXPIRING_SOON','EXPIRED','RETIRED') NOT NULL DEFAULT 'ACTIVE',
  notes TEXT NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_sw_category_status (category, license_status),
  KEY idx_sw_expiry (expiry_date),
  CONSTRAINT fk_sw_created_by
    FOREIGN KEY (created_by) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. Software assignments (to employee OR device, preserving revocation history)
CREATE TABLE IF NOT EXISTS software_assignments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  software_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NULL,
  asset_id BIGINT UNSIGNED NULL,
  assigned_by BIGINT UNSIGNED NOT NULL,
  revoked_by BIGINT UNSIGNED NULL,
  assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revoked_at DATETIME NULL,
  expiry_date DATE NULL,
  status ENUM('ACTIVE','REVOKED','EXPIRED') NOT NULL DEFAULT 'ACTIVE',
  notes VARCHAR(300) NULL,
  PRIMARY KEY (id),
  KEY idx_swa_software_status (software_id, status),
  KEY idx_swa_user_status (user_id, status),
  KEY idx_swa_asset_status (asset_id, status),
  CONSTRAINT fk_swa_software
    FOREIGN KEY (software_id) REFERENCES software_products (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_swa_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_swa_asset
    FOREIGN KEY (asset_id) REFERENCES assets (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_swa_assigned_by
    FOREIGN KEY (assigned_by) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_swa_revoked_by
    FOREIGN KEY (revoked_by) REFERENCES users (id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. Microsoft 365 license catalog
CREATE TABLE IF NOT EXISTS m365_license_catalog (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  plan_code VARCHAR(40) NOT NULL,
  license_name VARCHAR(120) NOT NULL,
  sku_part_number VARCHAR(80) NOT NULL,
  total_purchased INT UNSIGNED NOT NULL DEFAULT 0,
  subscription_status ENUM('ACTIVE','WARNING','SUSPENDED','EXPIRED','NOT_SYNCED') NOT NULL DEFAULT 'NOT_SYNCED',
  expiry_date DATE NULL,
  enabled_service_plans_json JSON NULL,
  source_mode ENUM('LOCAL_MANAGED','MICROSOFT_GRAPH') NOT NULL DEFAULT 'LOCAL_MANAGED',
  last_synced_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_m365_plan_code (plan_code),
  UNIQUE KEY uq_m365_sku (sku_part_number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO m365_license_catalog
  (plan_code, license_name, sku_part_number, total_purchased, subscription_status, enabled_service_plans_json, source_mode)
VALUES
  ('M365_E1', 'Microsoft 365 E1', 'STANDARDPACK', 0, 'NOT_SYNCED', JSON_ARRAY('Exchange Online', 'Microsoft Teams', 'SharePoint Online', 'OneDrive for Business'), 'LOCAL_MANAGED'),
  ('M365_E3', 'Microsoft 365 E3', 'SPE_E3', 0, 'NOT_SYNCED', JSON_ARRAY('Exchange Online', 'Microsoft Teams', 'SharePoint Online', 'OneDrive for Business', 'Microsoft 365 Apps', 'Entra ID P1', 'Intune Plan 1'), 'LOCAL_MANAGED'),
  ('M365_E5', 'Microsoft 365 E5', 'SPE_E5', 0, 'NOT_SYNCED', JSON_ARRAY('Exchange Online', 'Microsoft Teams', 'SharePoint Online', 'OneDrive for Business', 'Microsoft 365 Apps', 'Entra ID P2', 'Defender for Endpoint', 'Power BI Pro'), 'LOCAL_MANAGED');

-- 14. Microsoft 365 employee license assignments
CREATE TABLE IF NOT EXISTS m365_license_assignments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  catalog_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  assigned_by BIGINT UNSIGNED NOT NULL,
  revoked_by BIGINT UNSIGNED NULL,
  assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revoked_at DATETIME NULL,
  enabled_services_json JSON NULL,
  assignment_status ENUM('ACTIVE','REVOKED','PENDING_GRAPH') NOT NULL DEFAULT 'ACTIVE',
  source_mode ENUM('LOCAL_MANAGED','MICROSOFT_GRAPH') NOT NULL DEFAULT 'LOCAL_MANAGED',
  notes VARCHAR(300) NULL,
  PRIMARY KEY (id),
  KEY idx_m365a_catalog_status (catalog_id, assignment_status),
  KEY idx_m365a_user_status (user_id, assignment_status),
  CONSTRAINT fk_m365a_catalog
    FOREIGN KEY (catalog_id) REFERENCES m365_license_catalog (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_m365a_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_m365a_assigned_by
    FOREIGN KEY (assigned_by) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_m365a_revoked_by
    FOREIGN KEY (revoked_by) REFERENCES users (id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
