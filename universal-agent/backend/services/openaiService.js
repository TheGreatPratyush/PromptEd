const { createRemoteJWKSet, jwtVerify } = require('jose');
const hostId = require('../host');
const {
  generateOAuthValues,
  createAuthorizationUrl,
  REDIRECT_URI,
  OAUTH_ISSUER,
  TOKEN_ENDPOINT,
  JWKS_URI,
  RESOURCE_URI,
  DYNAMIC_CLIENT_ID,
} = require('../oauth-config');
const {
  createPendingSession,
  validateAndConsumeSession,
} = require('../oauth-session');
const credentialStore = require('./credentialStore');

const PLAN_USAGE_SCOPE = 'chatgpt.tokens.use.direct';
const MODELS_ENDPOINT = 'https://api.openai.com/v1/models';
const RESPONSES_ENDPOINT = 'https://api.openai.com/v1/responses';
const REFRESH_BUFFER_MS = 60 * 1000;

const defaultJwks = createRemoteJWKSet(new URL(JWKS_URI));
const refreshLocks = new Map();

function parseScopes(scopeValue) {
  if (Array.isArray(scopeValue)) return scopeValue.filter(Boolean);
  if (typeof scopeValue !== 'string') return [];
  return scopeValue
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function hasPlanUsageScope(scopes) {
  return parseScopes(scopes).includes(PLAN_USAGE_SCOPE);
}

/**
 * Initiates a new OpenAI OAuth flow, reusing any saved issued clientId.
 */
async function initiateOAuth(options = {}) {
  const { baseDir, sessionId: requestedSessionId, forceLocal } = options;
  const existingSession = requestedSessionId
    ? await credentialStore.getSession(requestedSessionId, { baseDir, forceLocal })
    : await credentialStore.getLocalDevFallbackSession({ baseDir, forceLocal });

  const expectedClientId = existingSession?.clientId || null;
  const sessionId = requestedSessionId || credentialStore.generateSessionId();

  const values = generateOAuthValues(expectedClientId);
  values.sessionId = sessionId;
  createPendingSession(values);

  const authorizationUrl = createAuthorizationUrl(values, expectedClientId);

  console.log('[OAuth] Initiation:', {
    hasVerifier: Boolean(values.verifier),
    redirectUri: values.redirectUri,
    hasExpectedClientId: Boolean(expectedClientId),
  });

  return {
    success: true,
    message: 'Authorization URL generated.',
    authorizationUrl,
    sessionId,
  };
}

/**
 * Verifies an OpenAI OIDC ID token using JWKS.
 */
async function verifyIdToken(idToken, expectedClientId, expectedNonce, jwks = defaultJwks) {
  if (!idToken) {
    throw new Error('Missing ID token in token response.');
  }

  const { payload } = await jwtVerify(idToken, jwks, {
    issuer: OAUTH_ISSUER,
    audience: expectedClientId,
  });

  if (!payload.sub) {
    throw new Error('ID token is missing required subject (sub) claim.');
  }

  if (expectedNonce && payload.nonce !== expectedNonce) {
    throw new Error('ID token nonce mismatch.');
  }

  return payload;
}

/**
 * Exchanges an authorization code for tokens at OpenAI's token endpoint.
 */
async function exchangeAuthorizationCode(
  { code, clientId, codeVerifier, redirectUri },
  fetchImpl = fetch
) {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: clientId,
    code,
    code_verifier: codeVerifier,
    redirect_uri: redirectUri,
    resource: RESOURCE_URI,
  });

  const response = await fetchImpl(TOKEN_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });

  const data = await response.json().catch(() => ({}));
  console.log('[OAuth] Token exchange HTTP status:', response.status);

  if (!response.ok) {
    console.error('[OAuth] Token exchange error:', {
      error: data.error || 'unknown_error',
      error_description: data.error_description || 'none',
    });
    const errMsg =
      data.error_description || data.error || 'Authorization code exchange failed.';
    const error = new Error(errMsg);
    error.statusCode = response.status >= 400 ? response.status : 400;
    throw error;
  }

  return data;
}

/**
 * Handles the OAuth loopback callback, validates state/client_id,
 * exchanges the code, verifies the ID token, and persists credentials.
 */
async function handleOAuthCallback(query, deps = {}) {
  const {
    fetchImpl = fetch,
    jwks = defaultJwks,
    baseDir,
  } = deps;

  const { code, state, error, error_description, client_id } = query || {};

  console.log('[OAuth] Callback received:', {
    hasCode: Boolean(code),
    hasState: Boolean(state),
    hasClientId: Boolean(client_id),
    hasError: Boolean(error),
  });

  const session = validateAndConsumeSession(state);
  console.log('[OAuth] State validation result:', { valid: Boolean(session) });
  if (!session) {
    const err = new Error('Invalid or expired OAuth state.');
    err.statusCode = 400;
    throw err;
  }

  console.log('[OAuth] Session check:', {
    hasVerifier: Boolean(session.verifier),
    redirectUriMatch: (session.redirectUri || REDIRECT_URI) === REDIRECT_URI,
  });

  if (error) {
    const err = new Error(
      error_description || `ChatGPT authorization failed: ${error}`
    );
    err.statusCode = 400;
    throw err;
  }

  if (!code) {
    const err = new Error('Missing authorization code.');
    err.statusCode = 400;
    throw err;
  }

  const issuedClientId = client_id || session.clientId;
  if (!issuedClientId || issuedClientId === DYNAMIC_CLIENT_ID) {
    const err = new Error('Missing or invalid issued client ID.');
    err.statusCode = 400;
    throw err;
  }

  if (session.clientId && client_id && session.clientId !== client_id) {
    const err = new Error('Unexpected client ID for returning sign-in.');
    err.statusCode = 400;
    throw err;
  }

  const tokenData = await exchangeAuthorizationCode(
    {
      code,
      clientId: issuedClientId,
      codeVerifier: session.verifier,
      redirectUri: session.redirectUri || REDIRECT_URI,
    },
    fetchImpl
  );

  const claims = await verifyIdToken(
    tokenData.id_token,
    issuedClientId,
    session.nonce,
    jwks
  );

  const grantedScopes = parseScopes(tokenData.scope || query.scope || '');
  const expiresInSec = Number(tokenData.expires_in) || 3600;
  const expiresAt = Date.now() + expiresInSec * 1000;

  const saved = await credentialStore.saveSession(
    {
      sessionId: session.sessionId,
      sub: claims.sub,
      email: claims.email || null,
      clientId: issuedClientId,
      hostId,
      idToken: tokenData.id_token,
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token || null,
      expiresAt,
      grantedScopes,
    },
    { baseDir, forceLocal: deps.forceLocal }
  );

  return {
    success: true,
    sessionId: saved.sessionId,
    sub: saved.sub,
    email: saved.email,
    clientId: saved.clientId,
    planUsageEnabled: hasPlanUsageScope(saved.grantedScopes),
    grantedScopes: saved.grantedScopes,
  };
}

/**
 * Refreshes an expired or expiring access token, preventing concurrent refreshes
 * for the same clientId.
 */
async function refreshAccessToken(account, deps = {}) {
  const { fetchImpl = fetch, baseDir } = deps;

  if (!account || !account.refreshToken) {
    const err = new Error('Authentication required. Please sign in again.');
    err.statusCode = 401;
    throw err;
  }

  const lockKey = account.sessionId || account.clientId;
  if (refreshLocks.has(lockKey)) {
    return refreshLocks.get(lockKey);
  }

  const refreshPromise = (async () => {
    try {
      const body = new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: account.clientId,
        refresh_token: account.refreshToken,
        resource: RESOURCE_URI,
      });

      const response = await fetchImpl(TOKEN_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data.access_token) {
        const err = new Error('Session expired. Please sign in again.');
        err.statusCode = 401;
        throw err;
      }

      const expiresInSec = Number(data.expires_in) || 3600;
      const updated = await credentialStore.saveSession(
        {
          ...account,
          accessToken: data.access_token,
          refreshToken: data.refresh_token || account.refreshToken,
          idToken: data.id_token || account.idToken,
          expiresAt: Date.now() + expiresInSec * 1000,
          grantedScopes: data.scope
            ? parseScopes(data.scope)
            : account.grantedScopes,
          savedAt: new Date().toISOString(),
        },
        { baseDir, forceLocal: deps.forceLocal }
      );

      return updated;
    } finally {
      refreshLocks.delete(lockKey);
    }
  })();

  refreshLocks.set(lockKey, refreshPromise);
  return refreshPromise;
}

async function resolveSession(deps = {}) {
  const { sessionId, baseDir, forceLocal } = deps;
  if (sessionId) {
    return credentialStore.getSession(sessionId, { baseDir, forceLocal });
  }
  return credentialStore.getLocalDevFallbackSession({ baseDir, forceLocal });
}

/**
 * Returns an active account with a valid (refreshed if needed) access token.
 */
async function getValidAccount(deps = {}) {
  const account = await resolveSession(deps);
  if (!account || !account.accessToken) {
    const err = new Error('Not connected. Please sign in with ChatGPT.');
    err.statusCode = 401;
    throw err;
  }

  if (account.expiresAt && Date.now() >= account.expiresAt - REFRESH_BUFFER_MS) {
    return refreshAccessToken(account, deps);
  }

  return account;
}

/**
 * Returns sanitized authentication status for the frontend (never exposes tokens).
 */
async function getAuthenticatedUser(deps = {}) {
  const normalizedDeps =
    typeof deps === 'string' ? { baseDir: deps } : deps;
  const account = await resolveSession(normalizedDeps);
  if (!account) {
    return {
      authenticated: false,
      provider: 'openai',
      planUsageEnabled: false,
      grantedScopes: [],
      account: null,
    };
  }

  const planUsageEnabled = hasPlanUsageScope(account.grantedScopes);

  return {
    authenticated: true,
    provider: 'openai',
    planUsageEnabled,
    grantedScopes: account.grantedScopes || [],
    account: {
      sub: account.sub,
      email: account.email,
      clientId: account.clientId,
    },
  };
}

/**
 * Lists available models from OpenAI, filtered to visibility === 'list'.
 */
async function listModels(deps = {}) {
  const { fetchImpl = fetch } = deps;
  const account = await getValidAccount(deps);

  const response = await fetchImpl(MODELS_ENDPOINT, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${account.accessToken}`,
    },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(
      data?.error?.message || 'Failed to fetch available models.'
    );
    err.statusCode = response.status === 401 ? 401 : 502;
    throw err;
  }

  const rawModels = Array.isArray(data.models)
    ? data.models
    : Array.isArray(data.data)
      ? data.data
      : [];
  const models = rawModels
    .filter((m) => m && m.visibility === 'list')
    .map((m) => ({
      slug: m.slug || m.id,
      display_name: m.display_name || m.name || m.slug || m.id,
    }));

  return models;
}

/**
 * Extracts assistant text from a Responses API JSON payload.
 */
function extractResponseText(data) {
  if (typeof data?.output_text === 'string' && data.output_text.length > 0) {
    return data.output_text;
  }

  if (Array.isArray(data?.output)) {
    const parts = [];
    for (const item of data.output) {
      if (Array.isArray(item?.content)) {
        for (const block of item.content) {
          if (typeof block?.text === 'string') {
            parts.push(block.text);
          }
        }
      }
    }
    if (parts.length > 0) {
      return parts.join('\n');
    }
  }

  return '';
}

/**
 * Parses a Server-Sent Events (SSE) stream from OpenAI's Responses API.
 */
async function parseResponsesSSE(response) {
  const text = await response.text();
  const lines = text.split(/\r?\n/);
  let accumulated = '';
  let completedResponse = null;

  for (const line of lines) {
    if (!line.startsWith('data:')) continue;
    const payloadStr = line.slice(5).trim();
    if (!payloadStr || payloadStr === '[DONE]') continue;

    let event;
    try {
      event = JSON.parse(payloadStr);
    } catch {
      continue;
    }

    if (event.type === 'response.output_text.delta' && typeof event.delta === 'string') {
      accumulated += event.delta;
    } else if (event.type === 'response.completed') {
      completedResponse = event.response || null;
    } else if (
      event.type === 'response.failed' ||
      event.type === 'response.incomplete' ||
      event.type === 'error'
    ) {
      const msg =
        event.error?.message ||
        event.response?.error?.message ||
        `OpenAI response ${event.type}.`;
      const err = new Error(msg);
      err.statusCode = 502;
      throw err;
    }
  }

  const finalText =
    (completedResponse && extractResponseText(completedResponse)) || accumulated;

  return {
    reply: finalText,
    model: completedResponse?.model || null,
  };
}

/**
 * Sends a message to OpenAI's public Responses API using the user's ChatGPT token.
 */
async function sendMessageToGPT(message, model, deps = {}) {
  const { fetchImpl = fetch, history = [] } = deps;
  const account = await getValidAccount(deps);

  if (!hasPlanUsageScope(account.grantedScopes)) {
    const err = new Error(
      'ChatGPT plan usage is disabled because the chatgpt.tokens.use.direct permission was not granted. Please sign out and authorize the requested permission.'
    );
    err.statusCode = 403;
    throw err;
  }

  if (!model || typeof model !== 'string') {
    const err = new Error('Please select a model before sending a message.');
    err.statusCode = 400;
    throw err;
  }

  const inputMessages = [];
  if (Array.isArray(history)) {
    for (const item of history) {
      if (
        item &&
        (item.role === 'user' || item.role === 'assistant') &&
        typeof item.content === 'string' &&
        item.content.trim().length > 0
      ) {
        inputMessages.push({
          role: item.role,
          content: item.content,
        });
      }
    }
  }
  inputMessages.push({ role: 'user', content: message });

  const response = await fetchImpl(RESPONSES_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${account.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      input: inputMessages,
      store: false,
      stream: true,
    }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const err = new Error(
      data?.error?.message ||
        data?.detail ||
        'Failed to generate a response from OpenAI.'
    );
    err.statusCode = response.status === 401 ? 401 : 502;
    throw err;
  }

  const contentType = response.headers?.get?.('content-type') || '';
  if (contentType.includes('text/event-stream') || typeof response.text === 'function') {
    const parsed = await parseResponsesSSE(response);
    return {
      success: true,
      reply: parsed.reply || 'No text output returned.',
      model: parsed.model || model,
    };
  }

  const data = await response.json().catch(() => ({}));
  const reply = extractResponseText(data);

  return {
    success: true,
    reply: reply || 'No text output returned.',
    model: data.model || model,
  };
}

/**
 * Signs out the active account by removing its stored credentials.
 */
async function logoutUser(deps = {}) {
  const normalizedDeps =
    typeof deps === 'string' ? { baseDir: deps } : deps;
  const account = await resolveSession(normalizedDeps);
  if (account?.sessionId) {
    await credentialStore.deleteSession(account.sessionId, normalizedDeps);
  }
  return {
    success: true,
    message: 'Signed out successfully.',
  };
}

module.exports = {
  initiateOAuth,
  handleOAuthCallback,
  exchangeAuthorizationCode,
  verifyIdToken,
  refreshAccessToken,
  getValidAccount,
  getAuthenticatedUser,
  listModels,
  sendMessageToGPT,
  logoutUser,
  hasPlanUsageScope,
  PLAN_USAGE_SCOPE,
};
