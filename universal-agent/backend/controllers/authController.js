const open = require('open');
const openaiService = require('../services/openaiService');

/**
 * GET /api/auth/status
 * Returns current authentication status (without exposing tokens).
 */
async function getStatus(_req, res, next) {
  try {
    const status = await openaiService.getAuthenticatedUser();
    res.json(status);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/auth/openai
 * Initiates OpenAI OAuth flow and opens the authorization URL.
 */
async function initiateOpenAIAuth(_req, res, next) {
  try {
    const result = await openaiService.initiateOAuth();
    res.json(result);

    if (result.authorizationUrl) {
      open(result.authorizationUrl).catch((err) => {
        console.error('Could not open browser:', err.message);
      });
    }
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/logout
 * Clears stored credentials for the active account.
 */
async function logout(_req, res, next) {
  try {
    const result = await openaiService.logoutUser();
    res.json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getStatus,
  initiateOpenAIAuth,
  logout,
};
