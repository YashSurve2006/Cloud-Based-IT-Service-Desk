import mysql from 'mysql2/promise';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

let pool = null;

function buildPoolOptions() {
  return {
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    waitForConnections: true,
    connectionLimit: env.DB_CONNECTION_LIMIT,
    queueLimit: 0,
    timezone: 'Z',
    charset: 'utf8mb4',
    multipleStatements: false,
    ...(env.DB_SSL ? { ssl: { rejectUnauthorized: true } } : {}),
  };
}

export function getPool() {
  if (!pool) {
    pool = mysql.createPool(buildPoolOptions());
  }
  return pool;
}

export async function pingDatabase() {
  const activePool = getPool();
  const [rows] = await activePool.execute('SELECT 1 AS ok');
  return Array.isArray(rows) && rows.length === 1;
}

export async function withTransaction(callback) {
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const result = await callback(connection);
    await connection.commit();
    return result;
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

export async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
    logger.info('MySQL connection pool closed');
  }
}
