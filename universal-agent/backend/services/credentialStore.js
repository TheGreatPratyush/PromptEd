const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { encryptJson, decryptJson } = require('./crypto');
const { isDatabaseConfigured, getPool } = require('./db');

const DEFAULT_CONFIG_DIR =
  process.env.DATA_DIR || path.join(os.homedir(), '.config', 'universal-agent');

function getCredentialsDir(baseDir = DEFAULT_CONFIG_DIR) {
  return path.join(baseDir, 'credentials');
}

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true, mode: 0o700 });
  }
}

function sanitizeId(id) {
  return String(id).replace(/[^a-zA-Z0-9._-]/g, '_');
}

function getSessionFilePath(sessionId, baseDir = DEFAULT_CONFIG_DIR) {
  return path.join(getCredentialsDir(baseDir), `session_${sanitizeId(sessionId)}.json`);
}

function getCredentialFilePath(clientId, baseDir = DEFAULT_CONFIG_DIR) {
  return path.join(getCredentialsDir(baseDir), `${sanitizeId(clientId)}.json`);
}

function getActiveAccountPath(baseDir = DEFAULT_CONFIG_DIR) {
  return path.join(getCredentialsDir(baseDir), '_active.json');
}

function atomicWriteJson(filePath, data) {
  const dir = path.dirname(filePath);
  ensureDir(dir);
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.chmodSync(tmpPath, 0o600);
  fs.renameSync(tmpPath, filePath);
}

function generateSessionId() {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Saves an encrypted per-user session record.
 * Uses PostgreSQL when DATABASE_URL is configured; otherwise encrypted local files.
 */
async function saveSession(record, options = {}) {
  const { baseDir = DEFAULT_CONFIG_DIR, encryptionKey } = options;

  if (!record || !record.clientId || record.clientId === 'dynamic_agent_client') {
    throw new Error('Cannot save credential record without a valid issued clientId.');
  }

  const sessionId = record.sessionId || generateSessionId();
  const encryptedTokens = encryptJson(
    {
      idToken: record.idToken,
      accessToken: record.accessToken,
      refreshToken: record.refreshToken || null,
    },
    encryptionKey
  );

  const grantedScopes = Array.isArray(record.grantedScopes) ? record.grantedScopes : [];
  const expiresAt = Number(record.expiresAt) || Date.now() + 3600 * 1000;

  if (isDatabaseConfigured() && !options.forceLocal) {
    const pool = getPool();
    await pool.query(
      `INSERT INTO users (sub, email) VALUES ($1, $2)
       ON CONFLICT (sub) DO UPDATE SET email = COALESCE(EXCLUDED.email, users.email)`,
      [record.sub, record.email || null]
    );
    await pool.query(
      `INSERT INTO sessions (session_id, user_sub, client_id, encrypted_tokens, expires_at, granted_scopes, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       ON CONFLICT (session_id) DO UPDATE SET
         client_id = EXCLUDED.client_id,
         encrypted_tokens = EXCLUDED.encrypted_tokens,
         expires_at = EXCLUDED.expires_at,
         granted_scopes = EXCLUDED.granted_scopes,
         updated_at = NOW()`,
      [
        sessionId,
        record.sub,
        record.clientId,
        encryptedTokens,
        expiresAt,
        grantedScopes,
      ]
    );
  } else {
    const payload = {
      sessionId,
      sub: record.sub,
      email: record.email || null,
      clientId: record.clientId,
      hostId: record.hostId || null,
      encryptedTokens,
      expiresAt,
      grantedScopes,
      savedAt: record.savedAt || new Date().toISOString(),
    };
    atomicWriteJson(getSessionFilePath(sessionId, baseDir), payload);

    // Preserve localhost single-user convenience only in non-production
    if (process.env.NODE_ENV !== 'production') {
      atomicWriteJson(getActiveAccountPath(baseDir), { sessionId, clientId: record.clientId });
    }
  }

  return {
    sessionId,
    sub: record.sub,
    email: record.email || null,
    clientId: record.clientId,
    idToken: record.idToken,
    accessToken: record.accessToken,
    refreshToken: record.refreshToken || null,
    expiresAt,
    grantedScopes,
  };
}

async function getSession(sessionId, options = {}) {
  const { baseDir = DEFAULT_CONFIG_DIR, encryptionKey } = options;
  if (!sessionId) return null;

  if (isDatabaseConfigured() && !options.forceLocal) {
    const pool = getPool();
    const { rows } = await pool.query(
      `SELECT s.session_id, s.user_sub, u.email, s.client_id, s.encrypted_tokens, s.expires_at, s.granted_scopes
       FROM sessions s
       JOIN users u ON u.sub = s.user_sub
       WHERE s.session_id = $1`,
      [sessionId]
    );
    if (rows.length === 0) return null;
    const row = rows[0];
    const tokens = decryptJson(row.encrypted_tokens, encryptionKey);
    return {
      sessionId: row.session_id,
      sub: row.user_sub,
      email: row.email,
      clientId: row.client_id,
      expiresAt: Number(row.expires_at),
      grantedScopes: row.granted_scopes || [],
      ...tokens,
    };
  }

  const filePath = getSessionFilePath(sessionId, baseDir);
  if (!fs.existsSync(filePath)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const tokens = decryptJson(raw.encryptedTokens, encryptionKey);
    return {
      sessionId: raw.sessionId,
      sub: raw.sub,
      email: raw.email,
      clientId: raw.clientId,
      hostId: raw.hostId,
      expiresAt: raw.expiresAt,
      grantedScopes: raw.grantedScopes || [],
      ...tokens,
    };
  } catch {
    return null;
  }
}

async function deleteSession(sessionId, options = {}) {
  const { baseDir = DEFAULT_CONFIG_DIR } = options;
  if (!sessionId) return false;

  if (isDatabaseConfigured() && !options.forceLocal) {
    const pool = getPool();
    const res = await pool.query(`DELETE FROM sessions WHERE session_id = $1`, [sessionId]);
    return res.rowCount > 0;
  }

  const filePath = getSessionFilePath(sessionId, baseDir);
  let deleted = false;
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
    deleted = true;
  }

  const activePath = getActiveAccountPath(baseDir);
  if (fs.existsSync(activePath)) {
    try {
      const active = JSON.parse(fs.readFileSync(activePath, 'utf8'));
      if (active.sessionId === sessionId) {
        fs.unlinkSync(activePath);
      }
    } catch {
      fs.unlinkSync(activePath);
    }
  }
  return deleted;
}

/**
 * Localhost-only fallback for single-user dev when no sessionId header is sent.
 * Disabled in production.
 */
async function getLocalDevFallbackSession(options = {}) {
  if (process.env.NODE_ENV === 'production' || isDatabaseConfigured()) {
    return null;
  }
  const { baseDir = DEFAULT_CONFIG_DIR } = options;
  const activePath = getActiveAccountPath(baseDir);
  if (!fs.existsSync(activePath)) return null;
  try {
    const { sessionId } = JSON.parse(fs.readFileSync(activePath, 'utf8'));
    if (sessionId) {
      return getSession(sessionId, options);
    }
  } catch {
    return null;
  }
  return null;
}

module.exports = {
  saveSession,
  getSession,
  deleteSession,
  getLocalDevFallbackSession,
  generateSessionId,
  getCredentialsDir,
  getCredentialFilePath,
  getSessionFilePath,
};
