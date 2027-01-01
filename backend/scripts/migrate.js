import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, '..', 'migrations');
const statusOnly = process.argv.includes('--status');

function getConfig() {
  const { DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD, DB_SSL } = process.env;
  if (!DB_HOST || !DB_NAME || !DB_USER) {
    throw new Error('Missing required database environment variables: DB_HOST, DB_NAME, DB_USER.');
  }
  if (!/^[a-zA-Z0-9_]+$/.test(DB_NAME)) {
    throw new Error('DB_NAME must contain only letters, numbers, and underscores.');
  }
  return {
    host: DB_HOST,
    port: Number(DB_PORT || 3306),
    user: DB_USER,
    password: DB_PASSWORD || '',
    database: DB_NAME,
    timezone: 'Z',
    charset: 'utf8mb4',
    multipleStatements: true,
    ...(DB_SSL === 'true' ? { ssl: { rejectUnauthorized: true } } : {}),
  };
}

function sha256(content) {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

async function ensureMigrationsTable(conn) {
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(255) NOT NULL,
      checksum CHAR(64) NOT NULL,
      execution_ms INT UNSIGNED NOT NULL,
      applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (version)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
}

async function main() {
  const config = getConfig();
  let conn;

  try {
    conn = await mysql.createConnection(config);
    await ensureMigrationsTable(conn);

    const files = (await fs.readdir(migrationsDir))
      .filter((name) => name.endsWith('.sql'))
      .sort((a, b) => a.localeCompare(b));

    const [appliedRows] = await conn.execute(
      'SELECT version, checksum, applied_at FROM schema_migrations ORDER BY version ASC'
    );
    const appliedMap = new Map(appliedRows.map((row) => [row.version, row]));

    if (statusOnly) {
      console.log(`Migration status for database "${config.database}":`);
      for (const file of files) {
        const applied = appliedMap.get(file);
        console.log(`  [${applied ? 'APPLIED' : 'PENDING'}] ${file}`);
      }
      return;
    }

    let appliedCount = 0;

    for (const file of files) {
      const fullPath = path.join(migrationsDir, file);
      const sql = await fs.readFile(fullPath, 'utf8');
      const checksum = sha256(sql);
      const existing = appliedMap.get(file);

      if (existing) {
        if (existing.checksum !== checksum) {
          throw new Error(
            `Checksum mismatch for already-applied migration "${file}". Never modify historical migrations; create a new migration file instead.`
          );
        }
        console.log(`Skipping already applied migration: ${file}`);
        continue;
      }

      console.log(`Applying migration: ${file} ...`);
      const startedAt = Date.now();
      try {
        await conn.query(sql);
        const executionMs = Date.now() - startedAt;
        await conn.execute(
          'INSERT INTO schema_migrations (version, checksum, execution_ms) VALUES (?, ?, ?)',
          [file, checksum, executionMs]
        );
        console.log(`Applied ${file} in ${executionMs}ms.`);
        appliedCount += 1;
      } catch (err) {
        throw new Error(
          `Migration "${file}" failed: ${err.message}. Execution halted; migration was NOT recorded as applied.`
        );
      }
    }

    console.log(
      appliedCount === 0
        ? 'Database schema is already up to date.'
        : `Successfully applied ${appliedCount} migration(s).`
    );
  } finally {
    if (conn) {
      await conn.end();
    }
  }
}

main().catch((err) => {
  console.error(`[MIGRATE ERROR] ${err.message}`);
  process.exit(1);
});
