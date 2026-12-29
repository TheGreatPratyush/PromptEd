const open = require('open');
const openaiService = require('../services/openaiService');

async function getStatus(req, res, next) {
  try {
    const status = await openaiService.getAuthenticatedUser({
      sessionId: req.sessionId,
    });
    res.json(status);
  } catch (err) {
    next(err);
  }
}

async function initiateOpenAIAuth(req, res, next) {
  try {
    const result = await openaiService.initiateOAuth({
      sessionId: req.sessionId,
    });
    res.json(result);

    if (result.authorizationUrl && process.env.NODE_ENV !== 'production') {
      open(result.authorizationUrl).catch((err) => {
        console.error('Could not open browser:', err.message);
      });
    }
  } catch (err) {
    next(err);
  }
}

async function exchangeCallback(req, res, next) {
  try {
    const result = await openaiService.handleOAuthCallback(req.body || {});
    res.json({
      success: true,
      planUsageEnabled: result.planUsageEnabled,
    });
  } catch (err) {
    next(err);
  }
}

async function logout(req, res, next) {
  try {
    const result = await openaiService.logoutUser({
      sessionId: req.sessionId,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getStatus,
  initiateOpenAIAuth,
  exchangeCallback,
  logout,
};
