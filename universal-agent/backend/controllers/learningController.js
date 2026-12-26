const learningEngine = require('../services/learning/learningEngine');
const historyStore = require('../services/learning/historyStore');
const { enhancePrompt } = require('../services/learning/promptEnhancer');

function getStrategies(_req, res) {
  res.json({
    success: true,
    strategies: learningEngine.listStrategies(),
  });
}

function transformPrompt(req, res) {
  const { prompt, strategy, autoDetect } = req.body || {};

  if (typeof prompt !== 'string' || prompt.trim().length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Prompt must be a non-empty string.',
    });
  }

  const settings = historyStore.getSettings();
  const result = learningEngine.prepareLearningPrompt(prompt, {
    strategy: strategy || settings.defaultStrategy,
    autoDetect: typeof autoDetect === 'boolean' ? autoDetect : settings.autoDetect,
  });

  return res.json({
    success: true,
    ...result,
  });
}

function getHistory(_req, res) {
  res.json({
    success: true,
    history: historyStore.listHistory(),
  });
}

function saveHistory(req, res) {
  const { id, title, originalPrompt, transformedPrompt, strategy, messages } =
    req.body || {};

  if (!originalPrompt && (!Array.isArray(messages) || messages.length === 0)) {
    return res.status(400).json({
      success: false,
      message: 'Either originalPrompt or messages is required.',
    });
  }

  const saved = historyStore.saveHistoryItem({
    id,
    title,
    originalPrompt,
    transformedPrompt,
    strategy,
    messages,
  });

  return res.status(201).json({
    success: true,
    item: saved,
  });
}

function deleteHistory(req, res) {
  const { id } = req.params;
  const deleted = historyStore.deleteHistoryItem(id);
  if (!deleted) {
    return res.status(404).json({
      success: false,
      message: 'Learning session not found.',
    });
  }
  return res.json({
    success: true,
  });
}

function getSettings(_req, res) {
  res.json({
    success: true,
    settings: historyStore.getSettings(),
  });
}

function updateSettings(req, res) {
  const updated = historyStore.updateSettings(req.body || {});
  res.json({
    success: true,
    settings: updated,
  });
}

async function enhance(req, res, next) {
  try {
    const { prompt, targetProvider, strategy } = req.body || {};
    if (typeof prompt !== 'string' || prompt.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Prompt must be a non-empty string.',
      });
    }

    const result = await enhancePrompt({ prompt, targetProvider, strategy });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getStrategies,
  transformPrompt,
  enhance,
  getHistory,
  saveHistory,
  deleteHistory,
  getSettings,
  updateSettings,
};
