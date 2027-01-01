import { getPool } from '../database/connection.js';

function executor(conn) {
  return conn || getPool();
}

export async function createToken({ userId, tokenHash, expiresAt, userAgent, ipAddress }, conn) {
  const [result] = await executor(conn).execute(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at, user_agent, ip_address)
     VALUES (?, ?, ?, ?, ?)`,
    [
      userId,
      tokenHash,
      expiresAt,
      userAgent ? String(userAgent).slice(0, 255) : null,
      ipAddress ? String(ipAddress).slice(0, 45) : null,
    ]
  );
  return Number(result.insertId);
}

export async function findByHashForUpdate(tokenHash, conn) {
  const [rows] = await executor(conn).execute(
    `SELECT id, user_id, token_hash, replaced_by_hash, expires_at, revoked_at
     FROM refresh_tokens
     WHERE token_hash = ?
     LIMIT 1
     FOR UPDATE`,
    [tokenHash]
  );
  return rows[0] || null;
}

export async function markRotated(id, replacedByHash, conn) {
  const [result] = await executor(conn).execute(
    `UPDATE refresh_tokens
     SET revoked_at = UTC_TIMESTAMP(), replaced_by_hash = ?
     WHERE id = ? AND revoked_at IS NULL`,
    [replacedByHash, id]
  );
  return result.affectedRows > 0;
}

export async function revokeByHash(tokenHash, conn) {
  const [result] = await executor(conn).execute(
    `UPDATE refresh_tokens
     SET revoked_at = UTC_TIMESTAMP()
     WHERE token_hash = ? AND revoked_at IS NULL`,
    [tokenHash]
  );
  return result.affectedRows > 0;
}

export async function revokeAllForUser(userId, conn) {
  const [result] = await executor(conn).execute(
    `UPDATE refresh_tokens
     SET revoked_at = UTC_TIMESTAMP()
     WHERE user_id = ? AND revoked_at IS NULL`,
    [userId]
  );
  return Number(result.affectedRows || 0);
}
