const fs = require('fs');
const path = require('path');
const os = require('os');

const DEFAULT_CONFIG_DIR = path.join(os.homedir(), '.config', 'universal-agent');

function getCredentialsDir(baseDir = DEFAULT_CONFIG_DIR) {
  return path.join(baseDir, 'credentials');
}

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true, mode: 0o700 });
  }
}

function sanitizeClientId(clientId) {
  return String(clientId).replace(/[^a-zA-Z0-9._-]/g, '_');
}

function getCredentialFilePath(clientId, baseDir = DEFAULT_CONFIG_DIR) {
  return path.join(getCredentialsDir(baseDir), `${sanitizeClientId(clientId)}.json`);
}

function getActiveAccountPath(baseDir = DEFAULT_CONFIG_DIR) {
  return path.join(getCredentialsDir(baseDir), '_active.json');
}

/**
 * Atomically writes JSON data to a file with owner-only (0600) permissions.
 */
function atomicWriteJson(filePath, data) {
  const dir = path.dirname(filePath);
  ensureDir(dir);

  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.chmodSync(tmpPath, 0o600);
  fs.renameSync(tmpPath, filePath);
}

/**
 * Saves an account credential record keyed by issued clientId.
 */
function saveAccount(record, baseDir = DEFAULT_CONFIG_DIR) {
  if (!record || !record.clientId || record.clientId === 'dynamic_agent_client') {
    throw new Error('Cannot save credential record without a valid issued clientId.');
  }

  const payload = {
    sub: record.sub,
    email: record.email || null,
    clientId: record.clientId,
    hostId: record.hostId,
    idToken: record.idToken,
    accessToken: record.accessToken,
    refreshToken: record.refreshToken || null,
    expiresAt: record.expiresAt,
    grantedScopes: Array.isArray(record.grantedScopes) ? record.grantedScopes : [],
    savedAt: record.savedAt || new Date().toISOString(),
  };

  const filePath = getCredentialFilePath(record.clientId, baseDir);
  atomicWriteJson(filePath, payload);
  atomicWriteJson(getActiveAccountPath(baseDir), { clientId: record.clientId });

  return payload;
}

function getAccount(clientId, baseDir = DEFAULT_CONFIG_DIR) {
  if (!clientId) return null;
  const filePath = getCredentialFilePath(clientId, baseDir);
  if (!fs.existsSync(filePath)) return null;

  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function getActiveAccount(baseDir = DEFAULT_CONFIG_DIR) {
  const activePath = getActiveAccountPath(baseDir);
  if (fs.existsSync(activePath)) {
    try {
      const { clientId } = JSON.parse(fs.readFileSync(activePath, 'utf8'));
      const account = getAccount(clientId, baseDir);
      if (account) return account;
    } catch {
      // Fall through to scanning credentials dir
    }
  }

  const credsDir = getCredentialsDir(baseDir);
  if (!fs.existsSync(credsDir)) return null;

  const files = fs
    .readdirSync(credsDir)
    .filter((f) => f.endsWith('.json') && f !== '_active.json');

  if (files.length === 0) return null;
  try {
    return JSON.parse(fs.readFileSync(path.join(credsDir, files[0]), 'utf8'));
  } catch {
    return null;
  }
}

function deleteAccount(clientId, baseDir = DEFAULT_CONFIG_DIR) {
  if (!clientId) return;
  const filePath = getCredentialFilePath(clientId, baseDir);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }

  const activePath = getActiveAccountPath(baseDir);
  if (fs.existsSync(activePath)) {
    try {
      const { clientId: activeId } = JSON.parse(fs.readFileSync(activePath, 'utf8'));
      if (activeId === clientId) {
        fs.unlinkSync(activePath);
      }
    } catch {
      fs.unlinkSync(activePath);
    }
  }
}

module.exports = {
  saveAccount,
  getAccount,
  getActiveAccount,
  deleteAccount,
  getCredentialsDir,
  getCredentialFilePath,
};
