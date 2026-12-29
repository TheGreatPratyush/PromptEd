/**
 * Extracts an opaque server-issued sessionId from the request headers.
 * Never trusts client-supplied user IDs or emails.
 */
function extractSessionId(req, _res, next) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    req.sessionId = authHeader.slice(7).trim() || null;
  } else if (typeof req.headers['x-session-id'] === 'string') {
    req.sessionId = req.headers['x-session-id'].trim() || null;
  } else {
    req.sessionId = null;
  }
  next();
}

function requireSession(req, res, next) {
  if (!req.sessionId) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required. Please sign in with ChatGPT.',
    });
  }
  return next();
}

module.exports = {
  extractSessionId,
  requireSession,
};
