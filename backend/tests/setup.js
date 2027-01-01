import dotenv from 'dotenv';

if (process.env.RUN_MYSQL_INTEGRATION_TESTS === 'true') {
  dotenv.config();
  if (process.env.TEST_DB_NAME) {
    process.env.DB_NAME = process.env.TEST_DB_NAME;
  }
}

process.env.NODE_ENV = 'test';
process.env.PORT = process.env.PORT || '5000';
process.env.HOST = process.env.HOST || '127.0.0.1';
process.env.LOG_LEVEL = 'silent';
process.env.FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
process.env.DB_HOST = process.env.DB_HOST || '127.0.0.1';
process.env.DB_PORT = process.env.DB_PORT || '3306';
process.env.DB_NAME = process.env.DB_NAME || 'it_service_desk_test';
process.env.DB_USER = process.env.DB_USER || 'test_user';
process.env.DB_PASSWORD = process.env.DB_PASSWORD || 'test_password_placeholder';
process.env.DB_SSL = process.env.DB_SSL || 'false';
process.env.JWT_ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET || 'test_access_secret_key_that_is_at_least_32_characters_long_01';
process.env.JWT_ACCESS_EXPIRES_IN = process.env.JWT_ACCESS_EXPIRES_IN || '15m';
process.env.JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET || 'test_refresh_secret_key_that_is_at_least_32_characters_long_02';
process.env.REFRESH_TOKEN_DAYS = process.env.REFRESH_TOKEN_DAYS || '7';
process.env.COOKIE_NAME = process.env.COOKIE_NAME || 'itdesk_rt';
process.env.COOKIE_SECURE = 'false';
process.env.COOKIE_SAMESITE = 'lax';
process.env.BCRYPT_SALT_ROUNDS = '4';
