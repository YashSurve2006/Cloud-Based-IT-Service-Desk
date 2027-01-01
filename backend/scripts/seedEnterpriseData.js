import bcrypt from 'bcrypt';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';

dotenv.config();

const DB_CONFIG = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'it_service_desk',
  timezone: 'Z',
};

function addDaysIso(days) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function daysAgoDateTime(days, hour = 9) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(hour, 15, 0, 0);
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

function daysAheadDateTime(days) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  d.setUTCHours(23, 59, 0, 0);
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

async function run() {
  const conn = await mysql.createConnection(DB_CONFIG);
  console.log(`Seeding genuine enterprise inventory records into "${DB_CONFIG.database}"...`);

  const devHash = await bcrypt.hash(process.env.SEED_DEMO_PASSWORD || 'CloudDesk@2027!', 10);

  // 1. Additional realistic employees (preserve existing ADM-0001, TECH-0001, EMP-0001 untouched)
  const newUsers = [
    ['TECH-0002', 'Rohan Kulkarni', 'rohan.kulkarni@clouddesk.local', 2, 'IT Support', 'Systems Administrator', '+91-98201-11002', 'Mumbai HQ — Floor 4', 1],
    ['EMP-0002', 'Priya Nair', 'priya.nair@clouddesk.local', 3, 'Engineering', 'Staff Backend Engineer', '+91-98201-11003', 'Mumbai HQ — Floor 3', 1],
    ['EMP-0003', 'Aarav Mehta', 'aarav.mehta@clouddesk.local', 3, 'Engineering', 'Frontend Tech Lead', '+91-98201-11004', 'Mumbai HQ — Floor 3', 1],
    ['EMP-0004', 'Neha Deshmukh', 'neha.deshmukh@clouddesk.local', 3, 'Finance', 'Senior Financial Analyst', '+91-98201-11005', 'Mumbai HQ — Floor 2', 1],
    ['EMP-0005', 'Vikram Sharma', 'vikram.sharma@clouddesk.local', 3, 'Design', 'Senior Product Designer', '+91-98201-11006', 'Pune Studio — Floor 2', 1],
    ['EMP-0006', 'Ananya Iyer', 'ananya.iyer@clouddesk.local', 3, 'Human Resources', 'HR Business Partner', '+91-98201-11007', 'Mumbai HQ — Floor 2', 1],
    ['EMP-0007', 'Kabir Verma', 'kabir.verma@clouddesk.local', 3, 'Sales', 'Enterprise Account Executive', '+91-98201-11008', 'Delhi Regional Office', 0],
    ['EMP-0008', 'Sneha Joshi', 'sneha.joshi@clouddesk.local', 3, 'Security', 'Information Security Analyst', '+91-98201-11009', 'Mumbai HQ — Floor 4', 1],
    ['EMP-0009', 'Arjun Patel', 'arjun.patel@clouddesk.local', 3, 'Engineering', 'DevOps & Cloud Engineer', '+91-98201-11010', 'Pune Studio — Floor 3', 1],
  ];

  for (const [code, name, email, roleId, dept, title, phone, loc, active] of newUsers) {
    await conn.execute(
      `INSERT IGNORE INTO users (employee_code, full_name, email, password_hash, role_id, department, job_title, phone, location, is_active, must_change_password)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, FALSE)`,
      [code, name, email, devHash, roleId, dept, title, phone, loc, active]
    );
  }

  const [userRows] = await conn.execute('SELECT id, employee_code, full_name, email, department FROM users');
  const userByCode = new Map(userRows.map((u) => [u.employee_code, u]));
  const adminId = userByCode.get('ADM-0001')?.id || 1;
  const techId = userByCode.get('TECH-0001')?.id || adminId;
  const tech2Id = userByCode.get('TECH-0002')?.id || techId;

  // 2. Employee Directory / AD profiles (explicitly LOCAL_MANAGED — zero fake live sync)
  const dirProfiles = [
    ['ADM-0001', 'IT Director', null, 'Mumbai HQ — Floor 4', 'ACTIVE', '2021-04-12', 'sys.admin', 'admin@clouddesk.internal', 'OU=Admins,OU=IT,DC=corp,DC=clouddesk,DC=internal', 'MANAGED_LOCAL', 1, 0, 18, 72],
    ['TECH-0001', 'Senior Desktop Support Engineer', 'ADM-0001', 'Mumbai HQ — Floor 4', 'ACTIVE', '2022-07-01', 'demo.tech', 'tech@clouddesk.internal', 'OU=Support,OU=IT,DC=corp,DC=clouddesk,DC=internal', 'MANAGED_LOCAL', 1, 0, 22, 68],
    ['TECH-0002', 'Systems Administrator', 'ADM-0001', 'Mumbai HQ — Floor 4', 'ACTIVE', '2023-02-15', 'rohan.kulkarni', 'rohan.kulkarni@clouddesk.internal', 'OU=Infra,OU=IT,DC=corp,DC=clouddesk,DC=internal', 'MANAGED_LOCAL', 1, 0, 12, 78],
    ['EMP-0001', 'Operations Coordinator', 'ADM-0001', 'Mumbai HQ — Floor 2', 'ACTIVE', '2023-06-10', 'demo.emp', 'employee@clouddesk.internal', 'OU=Operations,DC=corp,DC=clouddesk,DC=internal', 'MANAGED_LOCAL', 1, 0, 35, 55],
    ['EMP-0002', 'Staff Backend Engineer', 'ADM-0001', 'Mumbai HQ — Floor 3', 'ACTIVE', '2022-01-20', 'priya.nair', 'priya.nair@clouddesk.internal', 'OU=Engineering,DC=corp,DC=clouddesk,DC=internal', 'MANAGED_LOCAL', 1, 0, 10, 80],
    ['EMP-0003', 'Frontend Tech Lead', 'EMP-0002', 'Mumbai HQ — Floor 3', 'ACTIVE', '2023-03-08', 'aarav.mehta', 'aarav.mehta@clouddesk.internal', 'OU=Engineering,DC=corp,DC=clouddesk,DC=internal', 'MANAGED_LOCAL', 1, 0, 40, 50],
    ['EMP-0004', 'Senior Financial Analyst', 'ADM-0001', 'Mumbai HQ — Floor 2', 'ACTIVE', '2021-11-01', 'neha.deshmukh', 'neha.deshmukh@clouddesk.internal', 'OU=Finance,DC=corp,DC=clouddesk,DC=internal', 'LOCKED', 1, 1, 82, 8],
    ['EMP-0005', 'Senior Product Designer', 'EMP-0003', 'Pune Studio — Floor 2', 'ACTIVE', '2023-09-18', 'vikram.sharma', 'vikram.sharma@clouddesk.internal', 'OU=Design,DC=corp,DC=clouddesk,DC=internal', 'MANAGED_LOCAL', 1, 0, 27, 63],
    ['EMP-0006', 'HR Business Partner', 'ADM-0001', 'Mumbai HQ — Floor 2', 'ACTIVE', '2022-05-05', 'ananya.iyer', 'ananya.iyer@clouddesk.internal', 'OU=HR,DC=corp,DC=clouddesk,DC=internal', 'MANAGED_LOCAL', 1, 0, 14, 76],
    ['EMP-0007', 'Enterprise Account Executive', 'ADM-0001', 'Delhi Regional Office', 'TERMINATED', '2021-08-23', 'kabir.verma', 'kabir.verma@clouddesk.internal', 'OU=Disabled,OU=Users,DC=corp,DC=clouddesk,DC=internal', 'DISABLED', 0, 0, 120, -30],
    ['EMP-0008', 'Information Security Analyst', 'ADM-0001', 'Mumbai HQ — Floor 4', 'ACTIVE', '2024-01-15', 'sneha.joshi', 'sneha.joshi@clouddesk.internal', 'OU=Security,OU=IT,DC=corp,DC=clouddesk,DC=internal', 'MANAGED_LOCAL', 1, 0, 19, 71],
    ['EMP-0009', 'DevOps & Cloud Engineer', 'EMP-0002', 'Pune Studio — Floor 3', 'ACTIVE', '2024-04-01', 'arjun.patel', 'arjun.patel@clouddesk.internal', 'OU=DevOps,OU=Engineering,DC=corp,DC=clouddesk,DC=internal', 'MANAGED_LOCAL', 1, 0, 8, 82],
  ];

  for (const [code, desig, mgrCode, loc, empStatus, joinDate, adUser, upn, ou, adStatus, enabled, locked, pwdAgo, pwdExp] of dirProfiles) {
    const u = userByCode.get(code);
    if (!u) continue;
    const mgrId = mgrCode ? userByCode.get(mgrCode)?.id || null : null;
    await conn.execute(
      `INSERT INTO employee_directory_profiles
        (user_id, designation, manager_id, office_location, employment_status, joining_date, ad_username, upn, domain_name, organizational_unit, ad_account_status, ad_account_enabled, ad_account_locked, ad_last_login_at, ad_password_last_changed, ad_password_expiry, ad_groups_json, source_mode)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'corp.clouddesk.internal', ?, ?, ?, ?, ?, ?, ?, ?, 'LOCAL_MANAGED')
       ON DUPLICATE KEY UPDATE
         designation = VALUES(designation),
         manager_id = VALUES(manager_id),
         office_location = VALUES(office_location),
         employment_status = VALUES(employment_status),
         ad_account_status = VALUES(ad_account_status),
         ad_account_enabled = VALUES(ad_account_enabled),
         ad_account_locked = VALUES(ad_account_locked)`,
      [
        u.id, desig, mgrId, loc, empStatus, joinDate, adUser, upn, ou, adStatus, enabled, locked,
        daysAgoDateTime(enabled ? 1 : 45, 10),
        daysAgoDateTime(pwdAgo, 8),
        daysAheadDateTime(pwdExp),
        JSON.stringify(['Domain Users', `${u.department || 'General'} Team`, 'VPN-Allowed']),
      ]
    );
  }

  // 3. Real-world enterprise IT Assets & Endpoints (all 11 categories, real models!)
  const assets = [
    // Laptops
    { tag: 'AST-2027-0001', name: 'Dell Latitude 5550 (15.6" FHD)', hostname: 'LAP-OPS-001', cat: 'LAPTOP', brand: 'Dell', mfg: 'Dell Technologies', model: 'Latitude 5550', sn: 'DL5550-IN-8841A', status: 'ASSIGNED', holder: 'EMP-0001', pDate: '2025-03-10', cost: 1380, wExp: '2028-03-10', vendor: 'Dell India Direct', loc: 'Mumbai HQ — Floor 2', dept: 'Operations',
      hw: ['Intel Core Ultra 7 155U (12-Core)', '32 GB DDR5 5600MHz', '512 GB', 'NVMe PCIe Gen4 SSD', 'Intel Graphics', 'Dell 0W3K8N', 'A4:BB:6D:12:44:01', '10.10.20.11', '1.14.0', 'x64'],
      os: ['Windows 11', 'Windows 11 Pro', '24H2', '26100.3476', 'OEM_EMBEDDED', 'XXXXX-XXXXX-XXXXX-7K9Q2', 'ACTIVATED', '2025-03-12'],
      net: ['LAP-OPS-001', 'corp.clouddesk.internal', '10.10.20.11', 'A4:BB:6D:12:44:01', '10.10.0.10', '10.10.20.1', 'Intel Wi-Fi 6E AX211', 'WIFI', 'CONNECTED'],
      sec: ['cd_localadmin', 'ENABLED', 1, 'MANAGED_LOCAL', 'ENCRYPTED', 'HEALTHY', 'COMPLIANT'] },
    { tag: 'AST-2027-0002', name: 'Lenovo ThinkPad X1 Carbon Gen 12', hostname: 'LAP-IT-001', cat: 'LAPTOP', brand: 'Lenovo', mfg: 'Lenovo Group', model: 'ThinkPad X1 Carbon Gen 12', sn: 'PF4X1C12-9012K', status: 'ASSIGNED', holder: 'ADM-0001', pDate: '2025-01-20', cost: 2150, wExp: '2028-01-20', vendor: 'Redington India', loc: 'Mumbai HQ — Floor 4', dept: 'IT Operations',
      hw: ['Intel Core Ultra 7 155H (16-Core)', '32 GB LPDDR5x 6400MHz', '1 TB', 'NVMe PCIe Gen4 SSD', 'Intel Arc Graphics', 'Lenovo 21KC', 'C8:58:C0:71:18:02', '10.10.10.10', 'N3YET67W', 'x64'],
      os: ['Windows 11', 'Windows 11 Enterprise', '24H2', '26100.3476', 'VOLUME_LICENSE', 'XXXXX-XXXXX-XXXXX-4M2X8', 'ACTIVATED', '2025-01-22'],
      net: ['LAP-IT-001', 'corp.clouddesk.internal', '10.10.10.10', 'C8:58:C0:71:18:02', '10.10.0.10', '10.10.10.1', 'Intel Wi-Fi 6E AX211', 'BOTH', 'CONNECTED'],
      sec: ['cd_localadmin', 'ENABLED', 1, 'MANAGED_LOCAL', 'ENCRYPTED', 'HEALTHY', 'COMPLIANT'] },
    { tag: 'AST-2027-0003', name: 'Apple MacBook Pro 14" (M4 Pro)', hostname: 'MBP-ENG-002', cat: 'LAPTOP', brand: 'Apple', mfg: 'Apple Inc.', model: 'MacBook Pro 14-inch (M4 Pro, 2024)', sn: 'C02M4P14-4410Z', status: 'ASSIGNED', holder: 'EMP-0002', pDate: '2025-02-05', cost: 2299, wExp: '2028-02-05', vendor: 'Apple Authorized Reseller', loc: 'Mumbai HQ — Floor 3', dept: 'Engineering',
      hw: ['Apple M4 Pro (12-Core CPU / 16-Core GPU)', '24 GB Unified Memory', '1 TB', 'Apple NVMe SSD', 'Apple M4 Pro 16-Core GPU', 'Apple Silicon SoC', 'DC:A9:04:83:21:03', '10.10.30.14', 'iBoot-11881.81', 'ARM64'],
      os: ['macOS', 'Sequoia', '15.3.1', '24D70', 'OEM_EMBEDDED', null, 'ACTIVATED', '2025-02-06'],
      net: ['MBP-ENG-002', 'corp.clouddesk.internal', '10.10.30.14', 'DC:A9:04:83:21:03', '10.10.0.10', '10.10.30.1', 'Apple Broadcom Wi-Fi 6E', 'WIFI', 'CONNECTED'],
      sec: ['cd_macadmin', 'ENABLED', 0, 'NOT_CONFIGURED', 'ENCRYPTED', 'HEALTHY', 'COMPLIANT'] },
    { tag: 'AST-2027-0004', name: 'HP EliteBook 840 G11', hostname: 'LAP-FIN-004', cat: 'LAPTOP', brand: 'HP', mfg: 'HP Inc.', model: 'EliteBook 840 G11', sn: '5CG411840-7712B', status: 'ASSIGNED', holder: 'EMP-0004', pDate: '2024-09-18', cost: 1490, wExp: '2027-09-18', vendor: 'Ingram Micro India', loc: 'Mumbai HQ — Floor 2', dept: 'Finance',
      hw: ['Intel Core Ultra 5 135U (12-Core)', '16 GB DDR5 5600MHz', '512 GB', 'NVMe PCIe Gen4 SSD', 'Intel Graphics', 'HP 8C7F', '94:E6:F7:22:09:04', '10.10.22.18', 'W70 Ver. 01.04.02', 'x64'],
      os: ['Windows 11', 'Windows 11 Pro', '24H2', '26100.3476', 'OEM_EMBEDDED', 'XXXXX-XXXXX-XXXXX-9P4T1', 'ACTIVATED', '2024-09-20'],
      net: ['LAP-FIN-004', 'corp.clouddesk.internal', '10.10.22.18', '94:E6:F7:22:09:04', '10.10.0.10', '10.10.22.1', 'Intel Wi-Fi 6E AX211', 'WIFI', 'DISCONNECTED'],
      sec: ['cd_localadmin', 'ENABLED', 1, 'MANAGED_LOCAL', 'ENCRYPTED', 'HEALTHY', 'COMPLIANT'] },
    { tag: 'AST-2027-0005', name: 'Lenovo ThinkPad T14 Gen 5 (AMD)', hostname: 'LAP-DEV-009', cat: 'LAPTOP', brand: 'Lenovo', mfg: 'Lenovo Group', model: 'ThinkPad T14 Gen 5 (AMD)', sn: 'PF4T14G5-3319R', status: 'ASSIGNED', holder: 'EMP-0009', pDate: '2025-04-02', cost: 1620, wExp: '2028-04-02', vendor: 'Redington India', loc: 'Pune Studio — Floor 3', dept: 'Engineering',
      hw: ['AMD Ryzen 7 PRO 8840U (8-Core)', '32 GB DDR5 5600MHz', '1 TB', 'NVMe PCIe Gen4 SSD', 'AMD Radeon 780M', 'Lenovo 21MC', '60:45:CB:91:33:05', '10.20.30.22', 'R2KET42W', 'x64'],
      os: ['Ubuntu Linux', '24.04.2 LTS (Noble)', '24.04', '6.8.0-55-generic', 'UNKNOWN', null, 'ACTIVATED', '2025-04-03'],
      net: ['LAP-DEV-009', 'corp.clouddesk.internal', '10.20.30.22', '60:45:CB:91:33:05', '10.20.0.10', '10.20.30.1', 'Qualcomm FastConnect 7800', 'WIFI', 'CONNECTED'],
      sec: ['root', 'DISABLED', 0, 'NOT_CONFIGURED', 'ENCRYPTED', 'HEALTHY', 'COMPLIANT'] },
    { tag: 'AST-2027-0006', name: 'Dell Latitude 7450 Ultralight', hostname: 'LAP-STK-006', cat: 'LAPTOP', brand: 'Dell', mfg: 'Dell Technologies', model: 'Latitude 7450', sn: 'DL7450-IN-1104C', status: 'AVAILABLE', pDate: '2024-02-01', cost: 1790, wExp: addDaysIso(22), vendor: 'Dell India Direct', loc: 'Mumbai HQ — Stockroom A', dept: 'IT Operations',
      hw: ['Intel Core Ultra 7 165U', '32 GB LPDDR5x 6400MHz', '512 GB', 'NVMe SSD', 'Intel Graphics', 'Dell 0J94K2', 'A4:BB:6D:99:10:06', null, '1.11.2', 'x64'],
      os: ['Windows 11', 'Windows 11 Pro', '24H2', '26100.3476', 'OEM_EMBEDDED', 'XXXXX-XXXXX-XXXXX-2H6D5', 'ACTIVATED', '2024-02-02'],
      net: ['LAP-STK-006', 'corp.clouddesk.internal', null, 'A4:BB:6D:99:10:06', '10.10.0.10', null, 'Intel Wi-Fi 7 BE200', 'WIFI', 'NOT_CONFIGURED'],
      sec: ['cd_localadmin', 'ENABLED', 1, 'MANAGED_LOCAL', 'ENCRYPTED', 'HEALTHY', 'COMPLIANT'] },
    { tag: 'AST-2027-0007', name: 'HP EliteBook 640 G11', hostname: 'LAP-MNT-007', cat: 'LAPTOP', brand: 'HP', mfg: 'HP Inc.', model: 'EliteBook 640 G11', sn: '5CG411640-9915E', status: 'IN_MAINTENANCE', pDate: '2024-06-15', cost: 1180, wExp: '2027-06-15', vendor: 'Ingram Micro India', loc: 'IT Repair Bench — Floor 4', dept: 'IT Support',
      hw: ['Intel Core Ultra 5 125U', '16 GB DDR5', '512 GB', 'NVMe SSD', 'Intel Graphics', 'HP 8C80', '94:E6:F7:55:44:07', null, 'W74 Ver. 01.03.00', 'x64'],
      os: ['Windows 11', 'Windows 11 Pro', '23H2', '22631.4890', 'OEM_EMBEDDED', 'XXXXX-XXXXX-XXXXX-8C1N3', 'ACTIVATED', '2024-06-16'],
      net: ['LAP-MNT-007', 'corp.clouddesk.internal', null, '94:E6:F7:55:44:07', null, null, 'Realtek GbE + AX211', 'WIFI', 'DISCONNECTED'],
      sec: ['cd_localadmin', 'ENABLED', 0, 'NOT_CONFIGURED', 'SUSPENDED', 'OUTDATED', 'GRACE_PERIOD'] },
    { tag: 'AST-2027-0008', name: 'Microsoft Surface Laptop 6 for Business', hostname: 'LAP-SEC-008', cat: 'LAPTOP', brand: 'Microsoft', mfg: 'Microsoft Corp.', model: 'Surface Laptop 6 (13.5")', sn: 'MS-SL6-22910H', status: 'ASSIGNED', holder: 'EMP-0008', pDate: '2025-01-12', cost: 1699, wExp: '2028-01-12', vendor: 'Crayon India', loc: 'Mumbai HQ — Floor 4', dept: 'Security',
      hw: ['Intel Core Ultra 7 165H', '32 GB LPDDR5x', '1 TB', 'Removable NVMe SSD', 'Intel Arc Graphics', 'Microsoft Surface', '7C:ED:8D:44:88:08', '10.10.40.19', '14.201.140', 'x64'],
      os: ['Windows 11', 'Windows 11 Enterprise', '24H2', '26100.3476', 'VOLUME_LICENSE', 'XXXXX-XXXXX-XXXXX-5W8R4', 'ACTIVATED', '2025-01-13'],
      net: ['LAP-SEC-008', 'corp.clouddesk.internal', '10.10.40.19', '7C:ED:8D:44:88:08', '10.10.0.10', '10.10.40.1', 'Intel Wi-Fi 6E AX211', 'WIFI', 'CONNECTED'],
      sec: ['cd_secadmin', 'ENABLED', 1, 'MANAGED_LOCAL', 'ENCRYPTED', 'HEALTHY', 'COMPLIANT'] },

    // Desktops
    { tag: 'AST-2027-0009', name: 'Dell OptiPlex 7020 Micro', hostname: 'DSK-HR-001', cat: 'DESKTOP', brand: 'Dell', mfg: 'Dell Technologies', model: 'OptiPlex 7020 Micro', sn: 'OP7020M-6621A', status: 'ASSIGNED', holder: 'EMP-0006', pDate: '2024-08-14', cost: 920, wExp: '2027-08-14', vendor: 'Dell India Direct', loc: 'Mumbai HQ — Floor 2', dept: 'Human Resources',
      hw: ['Intel Core i5-14500T (14-Core)', '16 GB DDR5 4800MHz', '512 GB', 'NVMe SSD', 'Intel UHD 770', 'Dell 0K8N21', 'B0:7B:25:12:01:09', '10.10.24.12', '1.8.0', 'x64'],
      os: ['Windows 11', 'Windows 11 Pro', '24H2', '26100.3476', 'OEM_EMBEDDED', 'XXXXX-XXXXX-XXXXX-3L7M9', 'ACTIVATED', '2024-08-15'],
      net: ['DSK-HR-001', 'corp.clouddesk.internal', '10.10.24.12', 'B0:7B:25:12:01:09', '10.10.0.10', '10.10.24.1', 'Intel I219-LM Gigabit', 'ETHERNET', 'NOT_CONFIGURED'],
      sec: ['cd_localadmin', 'ENABLED', 1, 'MANAGED_LOCAL', 'ENCRYPTED', 'HEALTHY', 'COMPLIANT'] },
    { tag: 'AST-2027-0010', name: 'HP ProDesk 400 G9 SFF', hostname: 'DSK-SUP-002', cat: 'DESKTOP', brand: 'HP', mfg: 'HP Inc.', model: 'ProDesk 400 G9 Small Form Factor', sn: 'CZC400G9-2218D', status: 'ASSIGNED', holder: 'TECH-0001', pDate: '2024-04-10', cost: 1050, wExp: '2027-04-10', vendor: 'Ingram Micro India', loc: 'Mumbai HQ — Floor 4', dept: 'IT Support',
      hw: ['Intel Core i7-13700 (16-Core)', '32 GB DDR5', '512 GB', 'NVMe SSD', 'Intel UHD 770', 'HP 8958', '8C:DC:D4:15:02:10', '10.10.10.41', 'U23 Ver. 02.13.00', 'x64'],
      os: ['Windows 11', 'Windows 11 Pro', '23H2', '22631.4890', 'OEM_EMBEDDED', 'XXXXX-XXXXX-XXXXX-6Z2V1', 'ACTIVATED', '2024-04-11'],
      net: ['DSK-SUP-002', 'corp.clouddesk.internal', '10.10.10.41', '8C:DC:D4:15:02:10', '10.10.0.10', '10.10.10.1', 'Realtek PCIe GbE', 'ETHERNET', 'NOT_CONFIGURED'],
      sec: ['cd_localadmin', 'ENABLED', 1, 'MANAGED_LOCAL', 'ENCRYPTED', 'HEALTHY', 'COMPLIANT'] },
    { tag: 'AST-2027-0011', name: 'Apple Mac mini (M4, 2024)', hostname: 'MMN-STK-003', cat: 'DESKTOP', brand: 'Apple', mfg: 'Apple Inc.', model: 'Mac mini (M4, 2024)', sn: 'C07MM4-8021Q', status: 'AVAILABLE', pDate: '2025-01-30', cost: 799, wExp: '2028-01-30', vendor: 'Apple Authorized Reseller', loc: 'Pune Studio — Stockroom', dept: 'Design',
      hw: ['Apple M4 (10-Core)', '16 GB Unified Memory', '512 GB', 'Apple NVMe SSD', 'Apple M4 10-Core GPU', 'Apple Silicon SoC', 'DC:A9:04:77:03:11', null, 'iBoot-11881.81', 'ARM64'],
      os: ['macOS', 'Sequoia', '15.3.1', '24D70', 'OEM_EMBEDDED', null, 'ACTIVATED', '2025-01-30'],
      net: ['MMN-STK-003', 'corp.clouddesk.internal', null, 'DC:A9:04:77:03:11', null, null, '1GbE + Wi-Fi 6E', 'ETHERNET', 'NOT_CONFIGURED'],
      sec: ['cd_macadmin', 'ENABLED', 0, 'NOT_CONFIGURED', 'ENCRYPTED', 'HEALTHY', 'COMPLIANT'] },

    // Workstations
    { tag: 'AST-2027-0012', name: 'Dell Precision 5860 Tower Workstation', hostname: 'WKS-DSN-001', cat: 'WORKSTATION', brand: 'Dell', mfg: 'Dell Technologies', model: 'Precision 5860 Tower', sn: 'PR5860-5501W', status: 'ASSIGNED', holder: 'EMP-0005', pDate: '2025-02-18', cost: 4280, wExp: '2028-02-18', vendor: 'Dell India Direct', loc: 'Pune Studio — Floor 2', dept: 'Design',
      hw: ['Intel Xeon w5-2455X (12-Core)', '64 GB DDR5 ECC RDIMM', '2 TB', 'NVMe PCIe Gen4 SSD', 'NVIDIA RTX 4000 Ada (20 GB)', 'Dell 0X7P14', 'B0:7B:25:58:60:12', '10.20.20.15', '2.4.1', 'x64'],
      os: ['Windows 11', 'Windows 11 Pro for Workstations', '24H2', '26100.3476', 'VOLUME_LICENSE', 'XXXXX-XXXXX-XXXXX-1Q8B6', 'ACTIVATED', '2025-02-20'],
      net: ['WKS-DSN-001', 'corp.clouddesk.internal', '10.20.20.15', 'B0:7B:25:58:60:12', '10.20.0.10', '10.20.20.1', 'Aquantia 10GbE', 'ETHERNET', 'CONNECTED'],
      sec: ['cd_localadmin', 'ENABLED', 1, 'MANAGED_LOCAL', 'ENCRYPTED', 'HEALTHY', 'COMPLIANT'] },
    { tag: 'AST-2027-0013', name: 'Lenovo ThinkStation P3 Tower', hostname: 'WKS-ENG-002', cat: 'WORKSTATION', brand: 'Lenovo', mfg: 'Lenovo Group', model: 'ThinkStation P3 Tower', sn: 'MJ0P3TWR-7712S', status: 'ASSIGNED', holder: 'EMP-0003', pDate: '2025-01-05', cost: 3190, wExp: '2028-01-05', vendor: 'Redington India', loc: 'Mumbai HQ — Floor 3', dept: 'Engineering',
      hw: ['Intel Core i9-14900K (24-Core)', '64 GB DDR5 5200MHz', '2 TB', 'NVMe PCIe Gen4 SSD', 'NVIDIA RTX 2000 Ada (16 GB)', 'Lenovo 105A', 'C8:58:C0:99:30:13', '10.10.30.31', 'S0GKT35A', 'x64'],
      os: ['Windows 11', 'Windows 11 Pro for Workstations', '24H2', '26100.3476', 'VOLUME_LICENSE', 'XXXXX-XXXXX-XXXXX-4N5Y2', 'ACTIVATED', '2025-01-07'],
      net: ['WKS-ENG-002', 'corp.clouddesk.internal', '10.10.30.31', 'C8:58:C0:99:30:13', '10.10.0.10', '10.10.30.1', 'Intel I219-LM GbE', 'ETHERNET', 'CONNECTED'],
      sec: ['cd_localadmin', 'ENABLED', 1, 'MANAGED_LOCAL', 'ENCRYPTED', 'HEALTHY', 'COMPLIANT'] },

    // Monitors
    { tag: 'AST-2027-0014', name: 'Dell UltraSharp U2724DE 27" QHD', cat: 'MONITOR', brand: 'Dell', mfg: 'Dell Technologies', model: 'UltraSharp U2724DE', sn: 'CN-0U2724-4410', status: 'ASSIGNED', holder: 'EMP-0001', pDate: '2025-03-10', cost: 580, wExp: '2028-03-10', vendor: 'Dell India Direct', loc: 'Mumbai HQ — Floor 2', dept: 'Operations' },
    { tag: 'AST-2027-0015', name: 'LG UltraFine 32UN880K-B 32" 4K Ergo', cat: 'MONITOR', brand: 'LG', mfg: 'LG Electronics', model: '32UN880K-B', sn: '405NTLG-8801K', status: 'ASSIGNED', holder: 'EMP-0005', pDate: '2025-02-18', cost: 649, wExp: '2028-02-18', vendor: 'Ingram Micro India', loc: 'Pune Studio — Floor 2', dept: 'Design' },
    { tag: 'AST-2027-0016', name: 'BenQ PD2706UA 27" 4K Designer Monitor', cat: 'MONITOR', brand: 'BenQ', mfg: 'BenQ Corp.', model: 'PD2706UA', sn: 'ETP2706-3109P', status: 'AVAILABLE', pDate: '2024-01-25', cost: 629, wExp: addDaysIso(18), vendor: 'Redington India', loc: 'Mumbai HQ — Stockroom A', dept: 'Design' },

    // Keyboards & Mice
    { tag: 'AST-2027-0017', name: 'Logitech MX Keys S Wireless Keyboard', cat: 'KEYBOARD', brand: 'Logitech', mfg: 'Logitech', model: 'MX Keys S', sn: '2412LZ-MXKS-01', status: 'ASSIGNED', holder: 'EMP-0002', pDate: '2025-02-05', cost: 110, wExp: '2027-02-05', vendor: 'Amazon Business IN', loc: 'Mumbai HQ — Floor 3', dept: 'Engineering' },
    { tag: 'AST-2027-0018', name: 'Dell KB216 Wired Business Keyboard', cat: 'KEYBOARD', brand: 'Dell', mfg: 'Dell Technologies', model: 'KB216', sn: 'DL-KB216-90821', status: 'AVAILABLE', pDate: '2025-01-10', cost: 24, wExp: '2028-01-10', vendor: 'Dell India Direct', loc: 'Mumbai HQ — Stockroom A', dept: 'IT Operations' },
    { tag: 'AST-2027-0019', name: 'Logitech MX Master 3S Wireless Mouse', cat: 'MOUSE', brand: 'Logitech', mfg: 'Logitech', model: 'MX Master 3S', sn: '2412LZ-MXM3-01', status: 'ASSIGNED', holder: 'EMP-0002', pDate: '2025-02-05', cost: 99, wExp: '2027-02-05', vendor: 'Amazon Business IN', loc: 'Mumbai HQ — Floor 3', dept: 'Engineering' },
    { tag: 'AST-2027-0020', name: 'Logitech Lift Vertical Ergonomic Mouse', cat: 'MOUSE', brand: 'Logitech', mfg: 'Logitech', model: 'Lift Vertical', sn: '2409LZ-LIFT-12', status: 'ASSIGNED', holder: 'EMP-0006', pDate: '2024-08-14', cost: 69, wExp: '2026-08-14', vendor: 'Amazon Business IN', loc: 'Mumbai HQ — Floor 2', dept: 'Human Resources' },

    // Printers
    { tag: 'AST-2027-0021', name: 'HP LaserJet Pro MFP 4103fdw', hostname: 'PRT-FL3-001', cat: 'PRINTER', brand: 'HP', mfg: 'HP Inc.', model: 'LaserJet Pro MFP 4103fdw', sn: 'CNB4103-6612P', status: 'AVAILABLE', pDate: '2024-07-08', cost: 499, wExp: '2027-07-08', vendor: 'Ingram Micro India', loc: 'Mumbai HQ — Floor 3 Print Bay', dept: 'Operations',
      net: ['PRT-FL3-001', null, '10.10.50.21', '3C:52:82:11:41:03', '10.10.0.10', '10.10.50.1', 'HP Jetdirect 1GbE', 'ETHERNET', 'NOT_CONFIGURED'] },
    { tag: 'AST-2027-0022', name: 'Epson EcoTank Pro ET-5850', hostname: 'PRT-FIN-002', cat: 'PRINTER', brand: 'Epson', mfg: 'Seiko Epson', model: 'EcoTank Pro ET-5850', sn: 'X8ET5850-2214', status: 'AVAILABLE', pDate: '2024-02-10', cost: 899, wExp: addDaysIso(27), vendor: 'Redington India', loc: 'Mumbai HQ — Floor 2 Finance Bay', dept: 'Finance',
      net: ['PRT-FIN-002', null, '10.10.50.22', 'A8:A1:59:22:58:50', '10.10.0.10', '10.10.50.1', '10/100/1000 Ethernet', 'ETHERNET', 'NOT_CONFIGURED'] },

    // Servers
    { tag: 'AST-2027-0023', name: 'Dell PowerEdge R760 Rack Server', hostname: 'SRV-DC-001', cat: 'SERVER', brand: 'Dell', mfg: 'Dell Technologies', model: 'PowerEdge R760 (2U)', sn: 'PE-R760-MUM-01', status: 'AVAILABLE', pDate: '2025-01-18', cost: 11850, wExp: '2030-01-18', vendor: 'Dell Enterprise India', loc: 'Mumbai DC — Rack A04', dept: 'IT Operations',
      hw: ['2x Intel Xeon Gold 6430 (64 Cores Total)', '256 GB DDR5 4800MT/s ECC', '7.68 TB', 'Enterprise NVMe RAID-10', 'Matrox G200 (BMC)', 'Dell PowerEdge R760 Board', 'EC:2A:72:01:07:60', '10.10.0.21', 'iDRAC9 / BIOS 2.3.5', 'x64'],
      os: ['Windows Server', 'Datacenter Edition', '2025', '26100.3194', 'VOLUME_LICENSE', 'XXXXX-XXXXX-XXXXX-9S0D1', 'ACTIVATED', '2025-01-20'],
      net: ['SRV-DC-001', 'corp.clouddesk.internal', '10.10.0.21', 'EC:2A:72:01:07:60', '10.10.0.10', '10.10.0.1', 'Broadcom 25GbE SFP28 Dual', 'ETHERNET', 'NOT_CONFIGURED'],
      sec: ['Administrator', 'ENABLED', 1, 'MANAGED_AD', 'ENCRYPTED', 'HEALTHY', 'COMPLIANT'] },
    { tag: 'AST-2027-0024', name: 'HPE ProLiant DL380 Gen11', hostname: 'SRV-DR-002', cat: 'SERVER', brand: 'HPE', mfg: 'Hewlett Packard Enterprise', model: 'ProLiant DL380 Gen11', sn: 'USE380G11-PUNE2', status: 'AVAILABLE', pDate: '2024-10-05', cost: 8920, wExp: '2029-10-05', vendor: 'HPE India Partner', loc: 'Pune DR — Rack B02', dept: 'IT Operations',
      hw: ['2x Intel Xeon Silver 4416+ (40 Cores Total)', '128 GB DDR5 ECC SmartMemory', '4 TB', 'SAS 12G RAID-5', 'Embedded iLO 6 Video', 'HPE Gen11 Mainboard', '48:DF:37:02:03:80', '10.20.0.22', 'U54 v2.20', 'x64'],
      os: ['Ubuntu Server', '24.04.2 LTS', '24.04', '6.8.0-55-generic', 'UNKNOWN', null, 'ACTIVATED', '2024-10-07'],
      net: ['SRV-DR-002', 'corp.clouddesk.internal', '10.20.0.22', '48:DF:37:02:03:80', '10.20.0.10', '10.20.0.1', 'Intel E810 10GbE Dual', 'ETHERNET', 'NOT_CONFIGURED'],
      sec: ['root', 'DISABLED', 0, 'NOT_CONFIGURED', 'ENCRYPTED', 'HEALTHY', 'COMPLIANT'] },

    // Networking Devices
    { tag: 'AST-2027-0025', name: 'Cisco Catalyst 9300-24P Switch', hostname: 'NET-SW-001', cat: 'NETWORKING', brand: 'Cisco', mfg: 'Cisco Systems', model: 'Catalyst C9300-24P-A', sn: 'FCW2710-C9300A', status: 'AVAILABLE', pDate: '2024-06-01', cost: 4100, wExp: '2029-06-01', vendor: 'Cisco Gold Partner IN', loc: 'Mumbai DC — Core Rack A01', dept: 'IT Operations',
      os: ['Cisco IOS XE', 'Network Advantage', '17.12.4', 'Bengaluru', 'VOLUME_LICENSE', 'XXXXX-XXXXX-XXXXX-C93P1', 'ACTIVATED', '2024-06-03'],
      net: ['NET-SW-001', 'corp.clouddesk.internal', '10.10.0.2', 'F8:72:EA:93:00:24', '10.10.0.10', '10.10.0.1', '24x 1GbE PoE+ + 4x 10G SFP+', 'ETHERNET', 'NOT_CONFIGURED'] },
    { tag: 'AST-2027-0026', name: 'Fortinet FortiGate 60F Firewall', hostname: 'NET-FW-001', cat: 'NETWORKING', brand: 'Fortinet', mfg: 'Fortinet Inc.', model: 'FortiGate 60F', sn: 'FGT60FTK-240981', status: 'AVAILABLE', pDate: '2024-06-01', cost: 1120, wExp: '2027-06-01', vendor: 'SecureNet India', loc: 'Mumbai DC — Edge Rack A01', dept: 'Security',
      os: ['FortiOS', 'Enterprise Protection', '7.4.6', 'b2726', 'SUBSCRIPTION', 'XXXXX-XXXXX-XXXXX-FG60F', 'ACTIVATED', '2024-06-02'],
      net: ['NET-FW-001', 'corp.clouddesk.internal', '10.10.0.1', '90:6C:AC:60:F0:01', '1.1.1.1', '203.0.113.1', '10x GE RJ45', 'ETHERNET', 'CONNECTED'] },
    { tag: 'AST-2027-0027', name: 'Ubiquiti UniFi U6 Pro Access Point', hostname: 'NET-AP-001', cat: 'NETWORKING', brand: 'Ubiquiti', mfg: 'Ubiquiti Inc.', model: 'UniFi U6 Pro (U6-Pro)', sn: 'U6PRO-78458E-03', status: 'AVAILABLE', pDate: '2024-09-01', cost: 159, wExp: '2026-09-01', vendor: 'Ubiquiti Partner IN', loc: 'Mumbai HQ — Floor 3 Ceiling', dept: 'IT Operations',
      net: ['NET-AP-001', null, '10.10.5.31', '78:45:58:06:03:01', '10.10.0.10', '10.10.5.1', 'Wi-Fi 6 Dual-Band (4x4 MIMO)', 'WIFI', 'NOT_CONFIGURED'] },

    // Mobile Devices
    { tag: 'AST-2027-0028', name: 'Apple iPhone 15 Pro (256 GB)', hostname: 'MOB-SEC-001', cat: 'MOBILE', brand: 'Apple', mfg: 'Apple Inc.', model: 'iPhone 15 Pro (A3102)', sn: 'F2L15PRO-8821M', status: 'ASSIGNED', holder: 'EMP-0008', pDate: '2024-11-12', cost: 1199, wExp: '2026-11-12', vendor: 'Apple Authorized Reseller', loc: 'Mumbai HQ — Floor 4', dept: 'Security',
      os: ['iOS', 'iOS 18', '18.3.1', '22D72', 'OEM_EMBEDDED', null, 'ACTIVATED', '2024-11-12'] },
    { tag: 'AST-2027-0029', name: 'Samsung Galaxy S24 Ultra (512 GB)', hostname: 'MOB-STK-002', cat: 'MOBILE', brand: 'Samsung', mfg: 'Samsung Electronics', model: 'SM-S928B/DS', sn: 'R5CX24U-5520S', status: 'AVAILABLE', pDate: '2025-01-09', cost: 1299, wExp: '2027-01-09', vendor: 'Samsung Enterprise IN', loc: 'Mumbai HQ — Stockroom A', dept: 'Sales',
      os: ['Android', 'One UI 6.1', '14', 'UP1A', 'OEM_EMBEDDED', null, 'ACTIVATED', '2025-01-09'] },

    // Other IT Equipment / Peripheral (RETIRED)
    { tag: 'AST-2027-0030', name: 'Jabra Evolve2 65 Flex Headset', cat: 'PERIPHERAL', brand: 'Jabra', mfg: 'GN Audio', model: 'Evolve2 65 Flex', sn: 'JB-EV265F-0991', status: 'RETIRED', pDate: '2022-05-01', cost: 319, wExp: '2024-05-01', vendor: 'Amazon Business IN', loc: 'E-Waste Bin — Floor 4', dept: 'IT Support' },
  ];

  const assetIdByTag = new Map();
  let hndSeq = 1;
  for (const a of assets) {
    const [existing] = await conn.execute('SELECT id FROM assets WHERE asset_tag = ? LIMIT 1', [a.tag]);
    let assetId;
    if (existing.length > 0) {
      assetId = Number(existing[0].id);
    } else {
      const [res] = await conn.execute(
        `INSERT INTO assets
          (asset_tag, asset_name, hostname, category, brand, manufacturer, model, serial_number, status, purchase_date, purchase_cost, warranty_expiry, vendor, location, department, last_seen_at, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          a.tag, a.name, a.hostname || null, a.cat, a.brand, a.mfg, a.model, a.sn, a.status,
          a.pDate, a.cost, a.wExp, a.vendor, a.loc, a.dept,
          a.status === 'RETIRED' ? daysAgoDateTime(90) : daysAgoDateTime(0, 8),
          adminId,
        ]
      );
      assetId = Number(res.insertId);
    }
    assetIdByTag.set(a.tag, assetId);

    if (a.hw) {
      await conn.execute(
        `INSERT IGNORE INTO asset_hardware_specs
          (asset_id, processor, ram, storage_capacity, storage_type, graphics_card, motherboard, mac_address, ip_address, bios_version, device_architecture)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [assetId, ...a.hw]
      );
    }
    if (a.os) {
      await conn.execute(
        `INSERT IGNORE INTO asset_os_info
          (asset_id, operating_system, windows_edition, windows_version, os_build, product_key_status, product_key_masked, activation_status, os_install_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [assetId, ...a.os]
      );
    }
    if (a.net) {
      await conn.execute(
        `INSERT IGNORE INTO asset_network_info
          (asset_id, hostname, domain_name, ip_address, mac_address, dns_server, gateway, network_adapter, connection_type, vpn_status, last_network_check, last_device_checkin)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [assetId, ...a.net, daysAgoDateTime(0, 7), daysAgoDateTime(0, 8)]
      );
    }
    if (a.sec) {
      await conn.execute(
        `INSERT IGNORE INTO asset_security_info
          (asset_id, local_admin_account, local_admin_status, laps_enabled, laps_management_status, laps_last_rotated_at, laps_password_expiry, bitlocker_status, antivirus_status, compliance_status, laps_authorized_roles)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ADMIN')`,
        [assetId, ...a.sec.slice(0, 4), daysAgoDateTime(15), daysAheadDateTime(15), ...a.sec.slice(4)]
      );
    }

    if (a.holder && a.status === 'ASSIGNED') {
      const holderUser = userByCode.get(a.holder);
      if (holderUser) {
        const [activeAsg] = await conn.execute(
          'SELECT id FROM asset_assignments WHERE asset_id = ? AND returned_at IS NULL LIMIT 1',
          [assetId]
        );
        if (activeAsg.length === 0) {
          const hnd = `HND-2027-${String(hndSeq++).padStart(4, '0')}`;
          await conn.execute(
            `INSERT INTO asset_assignments (handover_number, asset_id, user_id, assigned_by, condition_out, accessories, department_at_assign, handover_status, assigned_at)
             VALUES (?, ?, ?, ?, 'Good / Verified', ?, ?, 'ACTIVE', ?)`,
            [
              hnd, assetId, holderUser.id, adminId,
              a.cat === 'LAPTOP' ? 'Original USB-C Charger, Laptop Backpack' : a.cat === 'WORKSTATION' ? 'Power Cable, DisplayPort Cable' : 'Standard Cable Kit',
              a.dept,
              daysAgoDateTime(60, 11),
            ]
          );
        }
      }
    }
  }

  // Maintenance history records
  const [[mCount]] = await conn.execute('SELECT COUNT(*) AS cnt FROM asset_maintenance_history');
  if (Number(mCount.cnt) === 0) {
    const maintRows = [
      ['AST-2027-0007', techId, 'REPAIR', 'Display hinge replacement & thermal paste service', 'Left hinge showed hairline crack; awaiting HP Care Pack part.', 'HP Authorized Service Center', 145.0, 4],
      ['AST-2027-0023', tech2Id, 'PREVENTIVE', 'Q4 firmware & iDRAC9 security update', 'Updated BIOS 2.3.5 and verified RAID-10 battery health.', 'Dell Enterprise Support', 0.0, 18],
      ['AST-2027-0025', tech2Id, 'UPGRADE', 'IOS XE 17.12.4 patching & PoE audit', 'Upgraded firmware during maintenance window.', 'Internal IT', 0.0, 32],
      ['AST-2027-0030', techId, 'RETIREMENT', 'Battery degradation — moved to e-waste retirement', 'Replaced headset after 3-year lifecycle.', 'Internal IT', 0.0, 75],
    ];
    for (const [tag, byId, type, summary, details, vendor, cost, ago] of maintRows) {
      const aid = assetIdByTag.get(tag);
      if (!aid) continue;
      await conn.execute(
        `INSERT INTO asset_maintenance_history (asset_id, performed_by, maintenance_type, summary, details, vendor, cost, performed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [aid, byId, type, summary, details, vendor, cost, daysAgoDateTime(ago, 14)]
      );
    }
  }

  // 4. Real Software Catalog & Assignments (masked keys only)
  const softwareData = [
    ['Microsoft 365 Apps for Enterprise', 'Microsoft', '16.0.18429', 'Enterprise', 'OFFICE_SUITE', 'SUBSCRIPTION', 'XXXXX-XXXXX-XXXXX-M365A', 25, '2025-01-01', '2027-12-31', 'Microsoft Enterprise IN', 12.0],
    ['Adobe Acrobat Pro DC', 'Adobe', '2024.005.20392', 'Pro', 'PRODUCTIVITY', 'PER_USER', 'XXXXX-XXXXX-XXXXX-ADBP4', 12, '2024-06-01', '2027-06-01', 'Redington India', 22.0],
    ['Adobe Creative Cloud All Apps', 'Adobe', '2025', 'Teams', 'DESIGN_CAD', 'SUBSCRIPTION', 'XXXXX-XXXXX-XXXXX-CC25T', 4, '2025-01-15', '2027-01-15', 'Redington India', 84.99],
    ['Autodesk AutoCAD', 'Autodesk', '2025.1', 'Commercial', 'DESIGN_CAD', 'SUBSCRIPTION', 'XXXXX-XXXXX-XXXXX-ACAD5', 3, '2024-08-01', '2027-08-01', 'Autodesk India Partner', 165.0],
    ['CrowdStrike Falcon Endpoint Protection', 'CrowdStrike', '7.21.19205', 'Enterprise', 'SECURITY_AV', 'PER_DEVICE', 'XXXXX-XXXXX-XXXXX-CSFL7', 30, '2025-01-01', '2027-12-31', 'SecureNet India', 9.5],
    ['Cisco Secure Client (AnyConnect VPN)', 'Cisco', '5.1.7.80', 'Apex', 'VPN', 'PER_USER', 'XXXXX-XXXXX-XXXXX-CSCV5', 25, '2024-06-01', '2027-06-01', 'Cisco Gold Partner IN', 4.5],
    ['JetBrains IntelliJ IDEA Ultimate', 'JetBrains', '2024.3.3', 'Ultimate', 'DEV_TOOLS', 'PER_USER', 'XXXXX-XXXXX-XXXXX-JBII3', 8, '2025-02-01', '2027-02-01', 'JetBrains Direct', 49.9],
    ['Zoom Workplace Pro', 'Zoom', '6.3.5', 'Business', 'PRODUCTIVITY', 'SUBSCRIPTION', 'XXXXX-XXXXX-XXXXX-ZM63B', 20, '2025-01-01', '2027-12-31', 'Zoom India', 14.99],
  ];

  const swIdByName = new Map();
  for (const s of softwareData) {
    const [existing] = await conn.execute('SELECT id FROM software_products WHERE software_name = ? LIMIT 1', [s[0]]);
    if (existing.length > 0) {
      swIdByName.set(s[0], Number(existing[0].id));
    } else {
      const [res] = await conn.execute(
        `INSERT INTO software_products
          (software_name, publisher, version, edition, category, license_type, license_key_masked, total_licenses, purchase_date, expiry_date, renewal_date, vendor, cost_per_license, license_status, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`,
        [...s.slice(0, 10), s[9], s[10], s[11], adminId]
      );
      swIdByName.set(s[0], Number(res.insertId));
    }
  }

  const [[swaCount]] = await conn.execute('SELECT COUNT(*) AS cnt FROM software_assignments');
  if (Number(swaCount.cnt) === 0) {
    const swAssignments = [
      ['CrowdStrike Falcon Endpoint Protection', null, 'AST-2027-0001'],
      ['CrowdStrike Falcon Endpoint Protection', null, 'AST-2027-0002'],
      ['CrowdStrike Falcon Endpoint Protection', null, 'AST-2027-0003'],
      ['CrowdStrike Falcon Endpoint Protection', null, 'AST-2027-0004'],
      ['CrowdStrike Falcon Endpoint Protection', null, 'AST-2027-0008'],
      ['CrowdStrike Falcon Endpoint Protection', null, 'AST-2027-0012'],
      ['CrowdStrike Falcon Endpoint Protection', null, 'AST-2027-0013'],
      ['CrowdStrike Falcon Endpoint Protection', null, 'AST-2027-0023'],
      ['Microsoft 365 Apps for Enterprise', 'EMP-0001', 'AST-2027-0001'],
      ['Microsoft 365 Apps for Enterprise', 'EMP-0004', 'AST-2027-0004'],
      ['Microsoft 365 Apps for Enterprise', 'EMP-0006', 'AST-2027-0009'],
      ['Adobe Acrobat Pro DC', 'EMP-0004', 'AST-2027-0004'],
      ['Adobe Acrobat Pro DC', 'EMP-0006', 'AST-2027-0009'],
      ['Adobe Creative Cloud All Apps', 'EMP-0005', 'AST-2027-0012'],
      ['Autodesk AutoCAD', 'EMP-0005', 'AST-2027-0012'],
      ['JetBrains IntelliJ IDEA Ultimate', 'EMP-0002', 'AST-2027-0003'],
      ['JetBrains IntelliJ IDEA Ultimate', 'EMP-0003', 'AST-2027-0013'],
      ['JetBrains IntelliJ IDEA Ultimate', 'EMP-0009', 'AST-2027-0005'],
      ['Cisco Secure Client (AnyConnect VPN)', 'EMP-0001', 'AST-2027-0001'],
      ['Cisco Secure Client (AnyConnect VPN)', 'EMP-0002', 'AST-2027-0003'],
      ['Cisco Secure Client (AnyConnect VPN)', 'EMP-0008', 'AST-2027-0008'],
      ['Zoom Workplace Pro', 'ADM-0001', null],
      ['Zoom Workplace Pro', 'EMP-0006', null],
    ];
    for (const [swName, empCode, tag] of swAssignments) {
      const swId = swIdByName.get(swName);
      if (!swId) continue;
      await conn.execute(
        `INSERT INTO software_assignments (software_id, user_id, asset_id, assigned_by, status, assigned_at)
         VALUES (?, ?, ?, ?, 'ACTIVE', ?)`,
        [swId, empCode ? userByCode.get(empCode)?.id || null : null, tag ? assetIdByTag.get(tag) || null : null, adminId, daysAgoDateTime(30)]
      );
    }
  }

  // 5. Microsoft 365 E1 / E3 / E5 Catalog seats + Assignments (honestly LOCAL_MANAGED)
  await conn.execute(`UPDATE m365_license_catalog SET total_purchased = 15, subscription_status = 'ACTIVE', expiry_date = '2027-12-31' WHERE plan_code = 'M365_E1'`);
  await conn.execute(`UPDATE m365_license_catalog SET total_purchased = 20, subscription_status = 'ACTIVE', expiry_date = '2027-12-31' WHERE plan_code = 'M365_E3'`);
  await conn.execute(`UPDATE m365_license_catalog SET total_purchased = 5, subscription_status = 'ACTIVE', expiry_date = '2027-12-31' WHERE plan_code = 'M365_E5'`);

  const [m365Rows] = await conn.execute('SELECT id, plan_code FROM m365_license_catalog');
  const m365IdByPlan = new Map(m365Rows.map((m) => [m.plan_code, Number(m.id)]));

  const [[maCount]] = await conn.execute('SELECT COUNT(*) AS cnt FROM m365_license_assignments');
  if (Number(maCount.cnt) === 0) {
    const planAlloc = [
      ['M365_E5', 'ADM-0001'], ['M365_E5', 'EMP-0008'],
      ['M365_E3', 'TECH-0001'], ['M365_E3', 'TECH-0002'], ['M365_E3', 'EMP-0002'], ['M365_E3', 'EMP-0003'], ['M365_E3', 'EMP-0004'], ['M365_E3', 'EMP-0005'],
      ['M365_E1', 'EMP-0001'], ['M365_E1', 'EMP-0006'], ['M365_E1', 'EMP-0009'],
    ];
    for (const [planCode, empCode] of planAlloc) {
      const catId = m365IdByPlan.get(planCode);
      const u = userByCode.get(empCode);
      if (!catId || !u) continue;
      await conn.execute(
        `INSERT INTO m365_license_assignments (catalog_id, user_id, assigned_by, assignment_status, source_mode, assigned_at)
         VALUES (?, ?, ?, 'ACTIVE', 'LOCAL_MANAGED', ?)`,
        [catId, u.id, adminId, daysAgoDateTime(45)]
      );
    }
  }

  // 6. Realistic Support Tickets, Comments & History (idempotent check)
  const [[tktCount]] = await conn.execute('SELECT COUNT(*) AS cnt FROM tickets');
  if (Number(tktCount.cnt) === 0) {
    const sampleTickets = [
      ['TKT-2027-0001', 'Corporate VPN disconnects every 15 minutes on home Wi-Fi', 'Cisco Secure Client 5.1 drops session after MFA renewal on Dell Latitude 5550.', 'NETWORK', 'HIGH', 'IN_PROGRESS', 'EMP-0001', 'TECH-0001', 'AST-2027-0001', null, 5, 1],
      ['TKT-2027-0002', 'Locked Active Directory account after password expiration', 'User Neha Deshmukh cannot sign in to Excel or Outlook on HP EliteBook 840 G11.', 'ACCESS_ACCOUNT', 'CRITICAL', 'ASSIGNED', 'EMP-0004', 'TECH-0002', 'AST-2027-0004', null, 2, -1],
      ['TKT-2027-0003', 'Install Autodesk AutoCAD 2025.1 plug-in updates', 'Needs licensed CAD plugin pack on Dell Precision 5860 workstation.', 'SOFTWARE', 'MEDIUM', 'OPEN', 'EMP-0005', null, 'AST-2027-0012', null, 1, 2],
      ['TKT-2027-0004', 'Display hinge cracked on HP EliteBook 640 G11', 'Laptop screen wobbles when opened; spare unit requested while in maintenance.', 'HARDWARE', 'HIGH', 'IN_PROGRESS', 'EMP-0006', 'TECH-0001', 'AST-2027-0007', null, 4, 0],
      ['TKT-2027-0005', 'HP LaserJet Pro MFP 4103fdw duplex tray paper jam', 'Floor 3 printer repeatedly stops at sheet 2 during double-sided jobs.', 'PRINTER_PERIPHERAL', 'LOW', 'RESOLVED', 'EMP-0002', 'TECH-0001', 'AST-2027-0021', 'Cleaned pickup rollers and replaced worn separator pad; verified 20-page duplex print test.', 6, 1],
      ['TKT-2027-0006', 'Request Microsoft 365 E3 upgrade for Power BI & desktop apps', 'Currently on M365 E1; need desktop Excel and Intune enrollment.', 'SOFTWARE', 'LOW', 'CLOSED', 'EMP-0003', 'TECH-0002', 'AST-2027-0013', 'Assigned M365 E3 license and confirmed Microsoft 365 Apps activation.', 12, 3],
    ];
    for (const [num, title, desc, cat, prio, status, reqCode, asnCode, tag, resNotes, createdAgo, dueDelta] of sampleTickets) {
      const reqId = userByCode.get(reqCode)?.id;
      const asnId = asnCode ? userByCode.get(asnCode)?.id : null;
      const assetId = tag ? assetIdByTag.get(tag) : null;
      const [res] = await conn.execute(
        `INSERT INTO tickets (ticket_number, title, description, category, priority, status, requester_id, assigned_to, asset_id, resolution_notes, due_at, first_responded_at, resolved_at, closed_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          num, title, desc, cat, prio, status, reqId, asnId, assetId, resNotes,
          daysAheadDateTime(dueDelta),
          asnId ? daysAgoDateTime(Math.max(createdAgo - 1, 0), 10) : null,
          ['RESOLVED', 'CLOSED'].includes(status) ? daysAgoDateTime(Math.max(createdAgo - 2, 0), 16) : null,
          status === 'CLOSED' ? daysAgoDateTime(Math.max(createdAgo - 3, 0), 12) : null,
          daysAgoDateTime(createdAgo, 9),
        ]
      );
      const tktId = Number(res.insertId);
      await conn.execute(`INSERT INTO ticket_history (ticket_id, actor_id, action, new_value, created_at) VALUES (?, ?, 'CREATED', 'OPEN', ?)`, [tktId, reqId, daysAgoDateTime(createdAgo, 9)]);
      if (num === 'TKT-2027-0001') {
        await conn.execute(`INSERT INTO ticket_comments (ticket_id, author_id, body, is_internal) VALUES (?, ?, 'Checking AnyConnect tunnel keep-alive timer and home router MTU.', TRUE)`, [tktId, techId]);
        await conn.execute(`INSERT INTO ticket_comments (ticket_id, author_id, body, is_internal) VALUES (?, ?, 'Could you confirm whether disconnects happen on Ethernet or only Wi-Fi?', FALSE)`, [tktId, techId]);
      }
    }
  }

  // 7. Realistic Infrastructure Incidents
  const [[incCount]] = await conn.execute('SELECT COUNT(*) AS cnt FROM incidents');
  if (Number(incCount.cnt) === 0) {
    const [i1] = await conn.execute(
      `INSERT INTO incidents (incident_number, title, description, severity, status, affected_service, reported_by, assigned_to, investigation_notes, detected_at)
       VALUES ('INC-2027-0001', 'Intermittent packet loss on Mumbai HQ Floor 3 Wi-Fi', 'Multiple engineering endpoints experiencing 8-12% packet loss connected to U6-Pro AP.', 'CRITICAL', 'INVESTIGATING', 'Corporate Wi-Fi / Core LAN', ?, ?, 'Suspected PoE budget spike on port Gi1/0/14 of Catalyst 9300-24P. Capturing syslog.', ?)`,
      [adminId, tech2Id, daysAgoDateTime(0, 6)]
    );
    await conn.execute('INSERT IGNORE INTO incident_assets (incident_id, asset_id) VALUES (?, ?), (?, ?)', [
      i1.insertId, assetIdByTag.get('AST-2027-0025'), i1.insertId, assetIdByTag.get('AST-2027-0027'),
    ]);

    const [i2] = await conn.execute(
      `INSERT INTO incidents (incident_number, title, description, severity, status, affected_service, reported_by, assigned_to, root_cause, resolution_details, detected_at, resolved_at)
       VALUES ('INC-2027-0002', 'Scheduled FortiGate 60F firmware maintenance window', 'Brief failover test while applying FortiOS 7.4.6 security patch.', 'MEDIUM', 'RESOLVED', 'Perimeter Firewall / VPN', ?, ?, 'Planned security advisory patching.', 'Applied FortiOS 7.4.6 and verified IPSec tunnel health.', ?, ?)`,
      [adminId, tech2Id, daysAgoDateTime(5, 2), daysAgoDateTime(5, 3)]
    );
    await conn.execute('INSERT IGNORE INTO incident_assets (incident_id, asset_id) VALUES (?, ?)', [
      i2.insertId, assetIdByTag.get('AST-2027-0026'),
    ]);
  }

  // 8. Seed initial sequences above inserted IDs so new creations never collide
  const seqInit = [
    ['AST', 2027, 30],
    ['HND', 2027, hndSeq],
    ['TKT', 2027, 6],
    ['INC', 2027, 2],
  ];
  for (const [type, year, val] of seqInit) {
    await conn.execute(
      `INSERT INTO id_sequences (entity_type, year_num, current_value) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE current_value = GREATEST(current_value, VALUES(current_value))`,
      [type, year, val]
    );
  }

  // 9. Sample notifications for Admin / Tech / Employee (idempotent)
  const [[nCount]] = await conn.execute('SELECT COUNT(*) AS cnt FROM notifications');
  if (Number(nCount.cnt) === 0) {
    await conn.execute(
      `INSERT INTO notifications (user_id, type, title, message, entity_type, entity_id) VALUES
        (?, 'CRITICAL_INCIDENT', 'CRITICAL Incident: INC-2027-0001', 'Intermittent packet loss on Mumbai HQ Floor 3 Wi-Fi.', 'INCIDENT', 1),
        (?, 'ASSET_ASSIGNED', 'IT asset assigned: AST-2027-0001', 'Dell Latitude 5550 (15.6" FHD) is assigned to your profile.', 'ASSET', ?),
        (?, 'TICKET_ASSIGNED', 'Ticket assigned: TKT-2027-0001', 'Corporate VPN disconnects every 15 minutes on home Wi-Fi.', 'TICKET', 1)`,
      [adminId, userByCode.get('EMP-0001')?.id || adminId, assetIdByTag.get('AST-2027-0001'), techId]
    );
  }

  // 10. Activity Log summary marker
  await conn.execute(
    `INSERT INTO activity_logs (actor_id, actor_role, action, entity_type, description, metadata_json)
     VALUES (?, 'ADMIN', 'ENTERPRISE_DATA_SEEDED', 'SYSTEM', 'Loaded realistic sample IT inventory, real hardware models, software, M365 plans, and tickets (LOCAL_MANAGED).', JSON_OBJECT('assets', 30, 'software', 8, 'mode', 'LOCAL_MANAGED'))`,
    [adminId]
  );

  // Print final counts
  console.log('\nFinal record counts in development database:');
  for (const t of [
    'users', 'employee_directory_profiles', 'assets', 'asset_hardware_specs',
    'asset_os_info', 'asset_network_info', 'asset_security_info',
    'asset_assignments', 'asset_maintenance_history', 'software_products',
    'software_assignments', 'm365_license_catalog', 'm365_license_assignments',
    'tickets', 'incidents', 'notifications',
  ]) {
    const [[r]] = await conn.execute(`SELECT COUNT(*) AS cnt FROM ${t}`);
    console.log(`  - ${t}: ${r.cnt}`);
  }

  await conn.end();
}

run().catch((err) => {
  console.error('Enterprise seed failed:', err.message);
  process.exit(1);
});
