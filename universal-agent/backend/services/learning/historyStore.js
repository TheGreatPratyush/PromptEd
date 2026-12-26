const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const DEFAULT_BASE_DIR = path.join(os.homedir(), '.config', 'universal-agent', 'learning');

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

function getHistoryPath(baseDir = DEFAULT_BASE_DIR) {
  return path.join(baseDir, 'history.json');
}

function getSettingsPath(baseDir = DEFAULT_BASE_DIR) {
  return path.join(baseDir, 'settings.json');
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

function listHistory(baseDir = DEFAULT_BASE_DIR) {
  const items = readJson(getHistoryPath(baseDir), []);
  return Array.isArray(items) ? items : [];
}

function saveHistoryItem(item, baseDir = DEFAULT_BASE_DIR) {
  const history = listHistory(baseDir);
  const entry = {
    id: item.id || crypto.randomUUID(),
    title:
      item.title ||
      String(item.originalPrompt || 'Learning Session').slice(0, 60),
    originalPrompt: item.originalPrompt || '',
    transformedPrompt: item.transformedPrompt || '',
    strategy: item.strategy || 'explain',
    messages: Array.isArray(item.messages) ? item.messages : [],
    createdAt: item.createdAt || new Date().toISOString(),
  };

  const existingIdx = history.findIndex((h) => h.id === entry.id);
  if (existingIdx >= 0) {
    history[existingIdx] = entry;
  } else {
    history.unshift(entry);
  }

  writeJson(getHistoryPath(baseDir), history.slice(0, 100));
  return entry;
}

function deleteHistoryItem(id, baseDir = DEFAULT_BASE_DIR) {
  const history = listHistory(baseDir);
  const filtered = history.filter((h) => h.id !== id);
  writeJson(getHistoryPath(baseDir), filtered);
  return filtered.length !== history.length;
}

function getSettings(baseDir = DEFAULT_BASE_DIR) {
  const saved = readJson(getSettingsPath(baseDir), {});
  return { ...DEFAULT_SETTINGS, ...saved };
}

function updateSettings(updates, baseDir = DEFAULT_BASE_DIR) {
  const current = getSettings(baseDir);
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

  writeJson(getSettingsPath(baseDir), next);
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
