import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { closePool, pingDatabase } from './database/connection.js';

const app = createApp();
let server = null;
let isShuttingDown = false;

async function start() {
  try {
    await pingDatabase();
    logger.info({ dbHost: env.DB_HOST, dbName: env.DB_NAME }, 'MySQL connection verified');
  } catch (err) {
    logger.error(
      { errCode: err?.code, dbHost: env.DB_HOST, dbName: env.DB_NAME },
      'Unable to connect to MySQL at startup. Ensure MySQL is running and backend/.env is configured.'
    );
    process.exit(1);
  }

  server = app.listen(env.PORT, env.HOST, () => {
    logger.info(
      { host: env.HOST, port: env.PORT, env: env.NODE_ENV },
      `IT Service Desk API listening on http://${env.HOST}:${env.PORT}/api/v1`
    );
  });
}

async function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  logger.info({ signal }, 'Graceful shutdown initiated');

  const forceTimer = setTimeout(() => {
    logger.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10000);
  forceTimer.unref();

  try {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
      logger.info('HTTP server closed');
    }
    await closePool();
    process.exit(0);
  } catch (err) {
    logger.error({ errMessage: err?.message }, 'Error during shutdown');
    process.exit(1);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  logger.error({ reason: reason instanceof Error ? reason.message : String(reason) }, 'Unhandled promise rejection');
});
process.on('uncaughtException', (err) => {
  logger.fatal({ errName: err.name, errMessage: err.message }, 'Uncaught exception');
  shutdown('uncaughtException');
});

start();
