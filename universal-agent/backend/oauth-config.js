const crypto = require('crypto');
const hostId = require('./host');

const REDIRECT_URI =
  process.env.OAUTH_REDIRECT_URI || 'http://127.0.0.1:1455/auth/callback';
const OAUTH_ISSUER = 'https://auth.openai.com';
const TOKEN_ENDPOINT = 'https://auth.openai.com/api/accounts/oauth/token';
const AUTHORIZE_ENDPOINT = 'https://auth.openai.com/api/accounts/authorize';
const JWKS_URI = 'https://auth.openai.com/.well-known/jwks.json';
const RESOURCE_URI = 'https://api.openai.com/v1';
const DYNAMIC_CLIENT_ID =
  process.env.OPENAI_CLIENT_ID || 'dynamic_agent_client';
const DEFAULT_SCOPE =
  'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct';

function generateOAuthValues(expectedClientId = null) {
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto
    .createHash('sha256')
    .update(verifier)
    .digest('base64url');

  return {
    state,
    nonce,
    verifier,
    challenge,
    clientId: expectedClientId || null,
    redirectUri: REDIRECT_URI,
  };
}

function createAuthorizationUrl(values, issuedClientId = null) {
  const clientId = issuedClientId || values.clientId || DYNAMIC_CLIENT_ID;
  const params = new URLSearchParams({
    client_id: clientId,
    agent_name_hint: 'Universal Agent',
    ext_agent_host_id: hostId,
    response_type: 'code',
    redirect_uri: values.redirectUri || REDIRECT_URI,
    scope: DEFAULT_SCOPE,
    resource: RESOURCE_URI,
    state: values.state,
    nonce: values.nonce,
    code_challenge_method: 'S256',
    code_challenge: values.challenge,
  });

  return `${AUTHORIZE_ENDPOINT}?${params.toString()}`;
}

module.exports = {
  generateOAuthValues,
  createAuthorizationUrl,
  REDIRECT_URI,
  OAUTH_ISSUER,
  TOKEN_ENDPOINT,
  AUTHORIZE_ENDPOINT,
  JWKS_URI,
  RESOURCE_URI,
  DYNAMIC_CLIENT_ID,
  DEFAULT_SCOPE,
};
