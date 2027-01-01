import { getPool } from '../database/connection.js';

function executor(conn) {
  return conn || getPool();
}

export function parseSettingValue(value, type) {
  if (type === 'NUMBER') {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  if (type === 'BOOLEAN') {
    return String(value).toLowerCase() === 'true' || value === '1';
  }
  if (type === 'JSON') {
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  }
  return value;
}

export function serializeSettingValue(value, type) {
  if (type === 'BOOLEAN') return value ? 'true' : 'false';
  if (type === 'JSON') return JSON.stringify(value);
  return String(value);
}

export async function getSettingsMap(keys, conn) {
  if (!Array.isArray(keys) || keys.length === 0) return {};
  const placeholders = keys.map(() => '?').join(', ');
  const [rows] = await executor(conn).execute(
    `SELECT setting_key, setting_value, value_type
     FROM system_settings
     WHERE setting_key IN (${placeholders})`,
    keys
  );
  const result = {};
  for (const row of rows) {
    result[row.setting_key] = parseSettingValue(row.setting_value, row.value_type);
  }
  return result;
}

export async function listAllSettings(conn) {
  const [rows] = await executor(conn).execute(
    `SELECT
       s.setting_key,
       s.setting_value,
       s.value_type,
       s.description,
       s.updated_by,
       u.full_name AS updated_by_name,
       s.updated_at
     FROM system_settings s
     LEFT JOIN users u ON u.id = s.updated_by
     ORDER BY s.setting_key ASC`
  );

  return rows.map((r) => ({
    key: r.setting_key,
    value: parseSettingValue(r.setting_value, r.value_type),
    valueType: r.value_type,
    description: r.description,
    updatedByName: r.updated_by_name ?? null,
    updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : null,
  }));
}

export async function findSettingByKeyForUpdate(key, conn) {
  const [rows] = await executor(conn).execute(
    'SELECT setting_key, setting_value, value_type FROM system_settings WHERE setting_key = ? LIMIT 1 FOR UPDATE',
    [key]
  );
  return rows[0] || null;
}

export async function updateSettingValue(key, serializedValue, updatedBy, conn) {
  await executor(conn).execute(
    'UPDATE system_settings SET setting_value = ?, updated_by = ? WHERE setting_key = ?',
    [serializedValue, updatedBy, key]
  );
}
