const crypto = require('crypto');

const SESSION_TTL_MS = 10 * 60 * 1000;
const pendingSessions = new Map();

function pruneExpiredSessions() {
  const now = Date.now();
  for (const [state, session] of pendingSessions.entries()) {
    if (now - session.createdAt > SESSION_TTL_MS) {
      pendingSessions.delete(state);
    }
  }
}

function createPendingSession(values) {
  pruneExpiredSessions();
  const session = {
    ...values,
    createdAt: values.createdAt || Date.now(),
  };
  pendingSessions.set(values.state, session);
  return session;
}

function validateAndConsumeSession(receivedState) {
  pruneExpiredSessions();
  if (!receivedState || typeof receivedState !== 'string') {
    return null;
  }

  for (const [state, session] of pendingSessions.entries()) {
    const expected = Buffer.from(state);
    const received = Buffer.from(receivedState);

    if (
      expected.length === received.length &&
      crypto.timingSafeEqual(expected, received)
    ) {
      if (Date.now() - session.createdAt > SESSION_TTL_MS) {
        pendingSessions.delete(state);
        return null;
      }
      pendingSessions.delete(state);
      return session;
    }
  }

  return null;
}

function getPendingSession(state) {
  pruneExpiredSessions();
  if (!state) return null;
  return pendingSessions.get(state) || null;
}

function clearPendingSession(state) {
  if (state) {
    pendingSessions.delete(state);
  } else {
    pendingSessions.clear();
  }
}

module.exports = {
  createPendingSession,
  validateAndConsumeSession,
  getPendingSession,
  clearPendingSession,
  SESSION_TTL_MS,
};
