const openaiService = require('../services/openaiService');

/**
 * GET /api/chat/models
 * Returns available models for the authenticated account.
 */
async function getModels(_req, res, next) {
  try {
    const models = await openaiService.listModels();
    res.json({
      success: true,
      models,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/chat
 * Validates incoming message and model, then delegates to openaiService.
 */
async function sendMessage(req, res, next) {
  try {
    const { message, model, history } = req.body || {};

    if (typeof message !== 'string' || message.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Message must be a non-empty string.',
      });
    }

    const result = await openaiService.sendMessageToGPT(message.trim(), model, {
      history: Array.isArray(history) ? history : [],
    });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getModels,
  sendMessage,
};
