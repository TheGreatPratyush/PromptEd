const learningEngine = require('../services/learning/learningEngine');
const historyStore = require('../services/learning/historyStore');
const { enhancePrompt } = require('../services/learning/promptEnhancer');
const openaiService = require('../services/openaiService');

async function resolveUserSub(req) {
  const user = await openaiService.getAuthenticatedUser({
    sessionId: req.sessionId,
  });
  if (user?.authenticated && user?.account?.sub) {
    return user.account.sub;
  }
  if (process.env.NODE_ENV === 'production') {
    return null;
  }
  return 'local';
}

function getStrategies(_req, res) {
  res.json({
    success: true,
    strategies: learningEngine.listStrategies(),
  });
}

async function transformPrompt(req, res, next) {
  try {
    const { prompt, strategy, autoDetect } = req.body || {};

    if (typeof prompt !== 'string' || prompt.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Prompt must be a non-empty string.',
      });
    }

    const userSub = (await resolveUserSub(req)) || 'local';
    const settings = await historyStore.getSettings(userSub);
    const result = learningEngine.prepareLearningPrompt(prompt, {
      strategy: strategy || settings.defaultStrategy,
      autoDetect:
        typeof autoDetect === 'boolean' ? autoDetect : settings.autoDetect,
    });

    return res.json({
      success: true,
      ...result,
    });
  } catch (err) {
    return next(err);
  }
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

    const result = await enhancePrompt(
      { prompt, targetProvider, strategy },
      { sessionId: req.sessionId }
    );
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

async function getHistory(req, res, next) {
  try {
    const userSub = await resolveUserSub(req);
    if (!userSub) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }
    const history = await historyStore.listHistory(userSub);
    return res.json({
      success: true,
      history,
    });
  } catch (err) {
    return next(err);
  }
}

async function saveHistory(req, res, next) {
  try {
    const userSub = await resolveUserSub(req);
    if (!userSub) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }
    const { id, title, originalPrompt, transformedPrompt, strategy, messages } =
      req.body || {};

    if (!originalPrompt && (!Array.isArray(messages) || messages.length === 0)) {
      return res.status(400).json({
        success: false,
        message: 'Either originalPrompt or messages is required.',
      });
    }

    const saved = await historyStore.saveHistoryItem(
      {
        id,
        title,
        originalPrompt,
        transformedPrompt,
        strategy,
        messages,
      },
      userSub
    );

    return res.status(201).json({
      success: true,
      item: saved,
    });
  } catch (err) {
    return next(err);
  }
}

async function deleteHistory(req, res, next) {
  try {
    const userSub = await resolveUserSub(req);
    if (!userSub) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }
    const { id } = req.params;
    const deleted = await historyStore.deleteHistoryItem(id, userSub);
    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: 'Learning session not found.',
      });
    }
    return res.json({
      success: true,
    });
  } catch (err) {
    return next(err);
  }
}

async function getSettings(req, res, next) {
  try {
    const userSub = (await resolveUserSub(req)) || 'local';
    const settings = await historyStore.getSettings(userSub);
    res.json({
      success: true,
      settings,
    });
  } catch (err) {
    next(err);
  }
}

async function updateSettings(req, res, next) {
  try {
    const userSub = await resolveUserSub(req);
    if (!userSub) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }
    const updated = await historyStore.updateSettings(req.body || {}, userSub);
    return res.json({
      success: true,
      settings: updated,
    });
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
