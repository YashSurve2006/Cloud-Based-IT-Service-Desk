import bcrypt from 'bcrypt';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import { z } from 'zod';

dotenv.config();

const ROLES_SEED = [
  { id: 1, code: 'ADMIN', name: 'Administrator', description: 'Full platform governance, users, assets, tickets, incidents, analytics, and settings.' },
  { id: 2, code: 'TECHNICIAN', name: 'Technician', description: 'Handles assigned tickets, troubleshooting notes, resolutions, and assigned incidents.' },
  { id: 3, code: 'EMPLOYEE', name: 'Employee', description: 'Creates support requests, tracks personal tickets, and views assigned IT assets.' },
];

const SETTINGS_SEED = [
  { key: 'sla_hours_critical', value: '4', type: 'NUMBER', description: 'Target SLA hours for CRITICAL priority tickets.' },
  { key: 'sla_hours_high', value: '12', type: 'NUMBER', description: 'Target SLA hours for HIGH priority tickets.' },
  { key: 'sla_hours_medium', value: '48', type: 'NUMBER', description: 'Target SLA hours for MEDIUM priority tickets.' },
  { key: 'sla_hours_low', value: '96', type: 'NUMBER', description: 'Target SLA hours for LOW priority tickets.' },
  { key: 'ticket_reopen_window_days', value: '7', type: 'NUMBER', description: 'Days after closure during which an owner may reopen a ticket.' },
  { key: 'allow_technician_self_assign', value: 'true', type: 'BOOLEAN', description: 'Allows technicians to self-assign unassigned OPEN tickets.' },
  { key: 'max_attachment_size_mb', value: '10', type: 'NUMBER', description: 'Maximum size per uploaded ticket attachment in MB.' },
  { key: 'max_attachments_per_ticket', value: '10', type: 'NUMBER', description: 'Maximum total attachments allowed per ticket.' },
  { key: 'sns_notifications_enabled', value: 'false', type: 'BOOLEAN', description: 'Toggle Amazon SNS email notification publishing.' },
  { key: 'organization_name', value: 'Enterprise IT Service Desk', type: 'STRING', description: 'Organization display name shown in portal header.' },
];

const seedAdminSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(190).transform((v) => v.toLowerCase()),
  employeeCode: z.string().trim().min(3).max(30).regex(/^[A-Za-z0-9_-]+$/).transform((v) => v.toUpperCase()),
  password: z
    .string()
    .min(12, 'SEED_ADMIN_PASSWORD must be at least 12 characters.')
    .max(128)
    .regex(/[A-Z]/, 'SEED_ADMIN_PASSWORD must contain an uppercase letter.')
    .regex(/[a-z]/, 'SEED_ADMIN_PASSWORD must contain a lowercase letter.')
    .regex(/[0-9]/, 'SEED_ADMIN_PASSWORD must contain a number.')
    .regex(/[^A-Za-z0-9]/, 'SEED_ADMIN_PASSWORD must contain a special character.'),
  department: z.string().trim().max(100).optional(),
});

async function main() {
  const { DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD, DB_SSL } = process.env;
  if (!DB_HOST || !DB_NAME || !DB_USER) {
    throw new Error('Missing DB_HOST, DB_NAME, or DB_USER environment variables.');
  }

  const saltRounds = Math.max(12, Number(process.env.BCRYPT_SALT_ROUNDS || 12));
  let conn;

  try {
    conn = await mysql.createConnection({
      host: DB_HOST,
      port: Number(DB_PORT || 3306),
      user: DB_USER,
      password: DB_PASSWORD || '',
      database: DB_NAME,
      timezone: 'Z',
      charset: 'utf8mb4',
      ...(DB_SSL === 'true' ? { ssl: { rejectUnauthorized: true } } : {}),
    });

    await conn.beginTransaction();

    for (const role of ROLES_SEED) {
      await conn.execute(
        `INSERT INTO roles (id, code, name, description)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description)`,
        [role.id, role.code, role.name, role.description]
      );
    }
    console.log(`Seeded/verified ${ROLES_SEED.length} role definitions.`);

    for (const setting of SETTINGS_SEED) {
      await conn.execute(
        `INSERT IGNORE INTO system_settings (setting_key, setting_value, value_type, description)
         VALUES (?, ?, ?, ?)`,
        [setting.key, setting.value, setting.type, setting.description]
      );
    }
    console.log(`Seeded/verified ${SETTINGS_SEED.length} default system settings.`);

    const rawAdmin = {
      fullName: process.env.SEED_ADMIN_FULL_NAME,
      email: process.env.SEED_ADMIN_EMAIL,
      employeeCode: process.env.SEED_ADMIN_EMPLOYEE_CODE,
      password: process.env.SEED_ADMIN_PASSWORD,
      department: process.env.SEED_ADMIN_DEPARTMENT || 'IT Operations',
    };

    const hasAnyAdminVar = Boolean(rawAdmin.email || rawAdmin.password || rawAdmin.employeeCode);
    if (!hasAnyAdminVar) {
      await conn.commit();
      console.log('No SEED_ADMIN_* credentials supplied; skipped admin user creation.');
      return;
    }

    const parsed = seedAdminSchema.safeParse(rawAdmin);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
      throw new Error(`Invalid SEED_ADMIN_* configuration: ${issues}`);
    }

    const admin = parsed.data;
    const [existingRows] = await conn.execute(
      `SELECT id, email, employee_code
       FROM users
       WHERE email = ? OR employee_code = ?
       LIMIT 1`,
      [admin.email, admin.employeeCode]
    );

    if (existingRows.length > 0) {
      await conn.commit();
      console.log(`Initial administrator already exists (${existingRows[0].employee_code}); skipped duplicate insert.`);
      return;
    }

    const passwordHash = await bcrypt.hash(admin.password, saltRounds);
    const [insertRes] = await conn.execute(
      `INSERT INTO users
        (employee_code, full_name, email, password_hash, role_id, department, job_title, is_active, must_change_password)
       VALUES (?, ?, ?, ?, 1, ?, 'System Administrator', TRUE, FALSE)`,
      [admin.employeeCode, admin.fullName, admin.email, passwordHash, admin.department ?? 'IT Operations']
    );

    await conn.execute(
      `INSERT INTO activity_logs (actor_id, actor_role, action, entity_type, entity_id, description)
       VALUES (?, 'ADMIN', 'ADMIN_SEEDED', 'USER', ?, ?)`,
      [insertRes.insertId, insertRes.insertId, `Initial administrator account seeded (${admin.employeeCode}).`]
    );

    await conn.commit();
    // Never print passwords or hashes to terminal logs
    console.log(`Initial ADMIN account created successfully for ${admin.employeeCode} (${admin.email}).`);
  } catch (err) {
    if (conn) {
      await conn.rollback();
    }
    throw err;
  } finally {
    if (conn) {
      await conn.end();
    }
  }
}

main().catch((err) => {
  console.error(`[SEED ERROR] ${err.message}`);
  process.exit(1);
});
