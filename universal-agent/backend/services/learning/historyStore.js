const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { isDatabaseConfigured, getPool } = require('../db');

const DEFAULT_BASE_DIR =
  process.env.DATA_DIR
    ? path.join(process.env.DATA_DIR, 'learning')
    : path.join(os.homedir(), '.config', 'universal-agent', 'learning');

const DEFAULT_SETTINGS = {
  learningModeDefault: true,
  defaultStrategy: 'auto',
  autoDetect: true,
  promptPreview: true,
  extensionEnabled: true,
  preserveContext: true,
};

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
}

function getHistoryPath(userSub = 'local', baseDir = DEFAULT_BASE_DIR) {
  const safeSub = String(userSub).replace(/[^a-zA-Z0-9._-]/g, '_');
  return path.join(baseDir, `history_${safeSub}.json`);
}

function getSettingsPath(userSub = 'local', baseDir = DEFAULT_BASE_DIR) {
  const safeSub = String(userSub).replace(/[^a-zA-Z0-9._-]/g, '_');
  return path.join(baseDir, `settings_${safeSub}.json`);
}

function readJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(filePath, data) {
  ensureDir(path.dirname(filePath));
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, filePath);
}

async function listHistory(userSub = 'local', baseDir = DEFAULT_BASE_DIR) {
  if (isDatabaseConfigured()) {
    const pool = getPool();
    const { rows } = await pool.query(
      `SELECT id, title, original_prompt AS "originalPrompt", strategy, messages, created_at AS "createdAt"
       FROM learning_history WHERE user_sub = $1 ORDER BY created_at DESC LIMIT 100`,
      [userSub]
    );
    return rows;
  }
  const items = readJson(getHistoryPath(userSub, baseDir), []);
  return Array.isArray(items) ? items : [];
}

async function saveHistoryItem(item, userSub = 'local', baseDir = DEFAULT_BASE_DIR) {
  const entry = {
    id: item.id || crypto.randomUUID(),
    title:
      item.title ||
      String(item.originalPrompt || 'Learning Session').slice(0, 60),
    originalPrompt: item.originalPrompt || '',
    strategy: item.strategy || 'explain',
    messages: Array.isArray(item.messages) ? item.messages : [],
    createdAt: item.createdAt || new Date().toISOString(),
  };

  if (isDatabaseConfigured()) {
    const pool = getPool();
    await pool.query(
      `INSERT INTO learning_history (id, user_sub, title, original_prompt, strategy, messages, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO UPDATE SET
         title = EXCLUDED.title,
         messages = EXCLUDED.messages
       WHERE learning_history.user_sub = $2`,
      [
        entry.id,
        userSub,
        entry.title,
        entry.originalPrompt,
        entry.strategy,
        JSON.stringify(entry.messages),
        entry.createdAt,
      ]
    );
    return entry;
  }

  const history = await listHistory(userSub, baseDir);
  const existingIdx = history.findIndex((h) => h.id === entry.id);
  if (existingIdx >= 0) {
    history[existingIdx] = entry;
  } else {
    history.unshift(entry);
  }

  writeJson(getHistoryPath(userSub, baseDir), history.slice(0, 100));
  return entry;
}

async function deleteHistoryItem(id, userSub = 'local', baseDir = DEFAULT_BASE_DIR) {
  if (isDatabaseConfigured()) {
    const pool = getPool();
    const res = await pool.query(
      `DELETE FROM learning_history WHERE id = $1 AND user_sub = $2`,
      [id, userSub]
    );
    return res.rowCount > 0;
  }
  const history = await listHistory(userSub, baseDir);
  const filtered = history.filter((h) => h.id !== id);
  writeJson(getHistoryPath(userSub, baseDir), filtered);
  return filtered.length !== history.length;
}

async function getSettings(userSub = 'local', baseDir = DEFAULT_BASE_DIR) {
  if (isDatabaseConfigured()) {
    const pool = getPool();
    const { rows } = await pool.query(
      `SELECT settings FROM learning_settings WHERE user_sub = $1`,
      [userSub]
    );
    return { ...DEFAULT_SETTINGS, ...(rows[0]?.settings || {}) };
  }
  const saved = readJson(getSettingsPath(userSub, baseDir), {});
  return { ...DEFAULT_SETTINGS, ...saved };
}

async function updateSettings(updates, userSub = 'local', baseDir = DEFAULT_BASE_DIR) {
  const current = await getSettings(userSub, baseDir);
  const next = { ...current };

  if (typeof updates.learningModeDefault === 'boolean') {
    next.learningModeDefault = updates.learningModeDefault;
  }
  if (typeof updates.defaultStrategy === 'string') {
    next.defaultStrategy = updates.defaultStrategy;
  }
  if (typeof updates.autoDetect === 'boolean') {
    next.autoDetect = updates.autoDetect;
  }
  if (typeof updates.promptPreview === 'boolean') {
    next.promptPreview = updates.promptPreview;
  }
  if (typeof updates.extensionEnabled === 'boolean') {
    next.extensionEnabled = updates.extensionEnabled;
  }
  if (typeof updates.preserveContext === 'boolean') {
    next.preserveContext = updates.preserveContext;
  }

  if (isDatabaseConfigured()) {
    const pool = getPool();
    await pool.query(
      `INSERT INTO learning_settings (user_sub, settings, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (user_sub) DO UPDATE SET settings = EXCLUDED.settings, updated_at = NOW()`,
      [userSub, JSON.stringify(next)]
    );
    return next;
  }

  writeJson(getSettingsPath(userSub, baseDir), next);
  return next;
}

module.exports = {
  listHistory,
  saveHistoryItem,
  deleteHistoryItem,
  getSettings,
  updateSettings,
  DEFAULT_SETTINGS,
};
