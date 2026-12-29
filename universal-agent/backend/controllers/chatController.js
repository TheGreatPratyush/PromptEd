const openaiService = require('../services/openaiService');

async function getModels(req, res, next) {
  try {
    const models = await openaiService.listModels({
      sessionId: req.sessionId,
    });
    res.json({
      success: true,
      models,
    });
  } catch (err) {
    next(err);
  }
}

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
      sessionId: req.sessionId,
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
