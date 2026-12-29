const { Pool } = require('pg');

let pool = null;

function isDatabaseConfigured() {
  return Boolean(process.env.DATABASE_URL);
}

function getPool() {
  if (!isDatabaseConfigured()) return null;
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl:
        process.env.NODE_ENV === 'production'
          ? { rejectUnauthorized: false }
          : false,
    });
  }
  return pool;
}

async function initDatabase() {
  const p = getPool();
  if (!p) return false;

  await p.query(`
    CREATE TABLE IF NOT EXISTS users (
      sub TEXT PRIMARY KEY,
      email TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS sessions (
      session_id TEXT PRIMARY KEY,
      user_sub TEXT NOT NULL REFERENCES users(sub) ON DELETE CASCADE,
      client_id TEXT NOT NULL,
      encrypted_tokens TEXT NOT NULL,
      expires_at BIGINT NOT NULL,
      granted_scopes TEXT[] NOT NULL DEFAULT '{}',
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS learning_history (
      id TEXT PRIMARY KEY,
      user_sub TEXT NOT NULL REFERENCES users(sub) ON DELETE CASCADE,
      title TEXT NOT NULL,
      original_prompt TEXT NOT NULL,
      strategy TEXT NOT NULL,
      messages JSONB NOT NULL DEFAULT '[]',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS learning_settings (
      user_sub TEXT PRIMARY KEY REFERENCES users(sub) ON DELETE CASCADE,
      settings JSONB NOT NULL DEFAULT '{}',
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  return true;
}

async function closeDatabase() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

module.exports = {
  isDatabaseConfigured,
  getPool,
  initDatabase,
  closeDatabase,
};
