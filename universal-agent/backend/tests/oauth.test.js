const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { generateKeyPair, SignJWT, exportJWK, createLocalJWKSet } = require('jose');

const {
  generateOAuthValues,
  OAUTH_ISSUER,
  DYNAMIC_CLIENT_ID,
} = require('../oauth-config');
const {
  createPendingSession,
  clearPendingSession,
} = require('../oauth-session');
const openaiService = require('../services/openaiService');
const credentialStore = require('../services/credentialStore');

let privateKey;
let localJwks;
let tmpDir;

async function signIdToken(claims, overrides = {}) {
  const jwt = new SignJWT({
    sub: 'user_123',
    email: 'user@example.com',
    ...claims,
  })
    .setProtectedHeader({ alg: 'RS256', kid: 'test-key-1' })
    .setIssuer(overrides.iss || OAUTH_ISSUER)
    .setAudience(overrides.aud || 'issued_client_123')
    .setIssuedAt();

  if (overrides.exp !== undefined) {
    jwt.setExpirationTime(overrides.exp);
  } else {
    jwt.setExpirationTime('1h');
  }

  return jwt.sign(privateKey);
}

describe('Sign in with ChatGPT Integration', () => {
  before(async () => {
    const pair = await generateKeyPair('RS256');
    privateKey = pair.privateKey;
    const jwk = await exportJWK(pair.publicKey);
    jwk.kid = 'test-key-1';
    jwk.use = 'sig';
    jwk.alg = 'RS256';
    localJwks = createLocalJWKSet({ keys: [jwk] });
  });

  afterEach(() => {
    clearPendingSession();
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
      tmpDir = null;
    }
  });

  it('1. Rejects state mismatch', async () => {
    const values = generateOAuthValues();
    createPendingSession(values);

    await assert.rejects(
      () =>
        openaiService.handleOAuthCallback({
          state: 'wrong_state',
          code: 'auth_code',
          client_id: 'issued_client_123',
        }),
      /Invalid or expired OAuth state/
    );
  });

  it('2. Rejects expired OAuth state', async () => {
    const values = generateOAuthValues();
    createPendingSession({
      ...values,
      createdAt: Date.now() - 11 * 60 * 1000,
    });

    await assert.rejects(
      () =>
        openaiService.handleOAuthCallback({
          state: values.state,
          code: 'auth_code',
          client_id: 'issued_client_123',
        }),
      /Invalid or expired OAuth state/
    );
  });

  it('3. Handles OAuth cancellation (access_denied)', async () => {
    const values = generateOAuthValues();
    createPendingSession(values);

    await assert.rejects(
      () =>
        openaiService.handleOAuthCallback({
          state: values.state,
          error: 'access_denied',
          error_description: 'User denied access',
        }),
      /User denied access/
    );
  });

  it('4. Rejects missing authorization code', async () => {
    const values = generateOAuthValues();
    createPendingSession(values);

    await assert.rejects(
      () =>
        openaiService.handleOAuthCallback({
          state: values.state,
          client_id: 'issued_client_123',
        }),
      /Missing authorization code/
    );
  });

  it('5. Rejects missing or dynamic issued client_id on initial registration', async () => {
    const values = generateOAuthValues();
    createPendingSession(values);

    await assert.rejects(
      () =>
        openaiService.handleOAuthCallback({
          state: values.state,
          code: 'auth_code',
          client_id: DYNAMIC_CLIENT_ID,
        }),
      /Missing or invalid issued client ID/
    );
  });

  it('6. Rejects unexpected client_id on returning sign-in', async () => {
    const values = generateOAuthValues('expected_client_123');
    createPendingSession(values);

    await assert.rejects(
      () =>
        openaiService.handleOAuthCallback({
          state: values.state,
          code: 'auth_code',
          client_id: 'different_client_456',
        }),
      /Unexpected client ID/
    );
  });

  it('7. Rejects invalid ID-token signature', async () => {
    const otherPair = await generateKeyPair('RS256');
    const badJwt = await new SignJWT({ sub: 'user_123', nonce: 'n1' })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key-1' })
      .setIssuer(OAUTH_ISSUER)
      .setAudience('issued_client_123')
      .setExpirationTime('1h')
      .sign(otherPair.privateKey);

    await assert.rejects(
      () =>
        openaiService.verifyIdToken(badJwt, 'issued_client_123', 'n1', localJwks)
    );
  });

  it('8. Rejects wrong issuer, audience, nonce, or expiry', async () => {
    const wrongIss = await signIdToken({ nonce: 'n1' }, { iss: 'https://evil.example' });
    await assert.rejects(() =>
      openaiService.verifyIdToken(wrongIss, 'issued_client_123', 'n1', localJwks)
    );

    const wrongAud = await signIdToken({ nonce: 'n1' }, { aud: 'other_client' });
    await assert.rejects(() =>
      openaiService.verifyIdToken(wrongAud, 'issued_client_123', 'n1', localJwks)
    );

    const wrongNonce = await signIdToken({ nonce: 'wrong_nonce' });
    await assert.rejects(
      () =>
        openaiService.verifyIdToken(wrongNonce, 'issued_client_123', 'n1', localJwks),
      /nonce mismatch/
    );

    const expired = await signIdToken({ nonce: 'n1' }, { exp: Math.floor(Date.now() / 1000) - 60 });
    await assert.rejects(() =>
      openaiService.verifyIdToken(expired, 'issued_client_123', 'n1', localJwks)
    );
  });

  it('9. Disables plan usage when chatgpt.tokens.use.direct scope is missing', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ua-test-'));
    const values = generateOAuthValues();
    createPendingSession(values);
    const idToken = await signIdToken({ nonce: values.nonce });

    const mockFetch = async () => ({
      ok: true,
      json: async () => ({
        access_token: 'access_123',
        refresh_token: 'refresh_123',
        id_token: idToken,
        expires_in: 3600,
        scope: 'openid profile email',
      }),
    });

    const result = await openaiService.handleOAuthCallback(
      {
        state: values.state,
        code: 'auth_code',
        client_id: 'issued_client_123',
      },
      { fetchImpl: mockFetch, jwks: localJwks, baseDir: tmpDir }
    );

    assert.equal(result.success, true);
    assert.equal(result.planUsageEnabled, false);

    await assert.rejects(
      () => openaiService.sendMessageToGPT('Hi', 'gpt-4o', { baseDir: tmpDir }),
      /ChatGPT plan usage is disabled/
    );
  });

  it('10. Completes successful token exchange and stores credentials with 0600', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ua-test-'));
    const values = generateOAuthValues();
    createPendingSession(values);
    const idToken = await signIdToken({ nonce: values.nonce });

    const mockFetch = async () => ({
      ok: true,
      json: async () => ({
        access_token: 'access_123',
        refresh_token: 'refresh_123',
        id_token: idToken,
        expires_in: 3600,
        scope: 'openid profile email offline_access chatgpt.tokens.use.direct',
      }),
    });

    const result = await openaiService.handleOAuthCallback(
      {
        state: values.state,
        code: 'auth_code',
        client_id: 'issued_client_123',
      },
      { fetchImpl: mockFetch, jwks: localJwks, baseDir: tmpDir }
    );

    assert.equal(result.success, true);
    assert.equal(result.sub, 'user_123');
    assert.equal(result.planUsageEnabled, true);

    const credPath = credentialStore.getSessionFilePath(result.sessionId, tmpDir);
    const mode = fs.statSync(credPath).mode & 0o777;
    assert.equal(mode, 0o600);
  });

  it('11. Refreshes tokens and persists rotating refresh token', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ua-test-'));
    const account = await credentialStore.saveSession(
      {
        sub: 'user_123',
        email: 'user@example.com',
        clientId: 'issued_client_123',
        hostId: 'urn:uuid:test',
        idToken: 'id_old',
        accessToken: 'access_old',
        refreshToken: 'refresh_old',
        expiresAt: Date.now() - 1000,
        grantedScopes: ['openid', 'chatgpt.tokens.use.direct'],
      },
      { baseDir: tmpDir, forceLocal: true }
    );

    const mockFetch = async () => ({
      ok: true,
      json: async () => ({
        access_token: 'access_new',
        refresh_token: 'refresh_new',
        expires_in: 3600,
      }),
    });

    const updated = await openaiService.refreshAccessToken(account, {
      fetchImpl: mockFetch,
      baseDir: tmpDir,
      forceLocal: true,
    });

    assert.equal(updated.accessToken, 'access_new');
    assert.equal(updated.refreshToken, 'refresh_new');

    const stored = await credentialStore.getSession(account.sessionId, {
      baseDir: tmpDir,
      forceLocal: true,
    });
    assert.equal(stored.accessToken, 'access_new');
    assert.equal(stored.refreshToken, 'refresh_new');
  });

  it('12. Discovers models filtered to visibility === "list"', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ua-test-'));
    const session = await credentialStore.saveSession(
      {
        sub: 'user_123',
        clientId: 'issued_client_123',
        hostId: 'urn:uuid:test',
        idToken: 'id_123',
        accessToken: 'access_123',
        refreshToken: 'refresh_123',
        expiresAt: Date.now() + 3600 * 1000,
        grantedScopes: ['openid', 'chatgpt.tokens.use.direct'],
      },
      { baseDir: tmpDir, forceLocal: true }
    );

    const mockFetch = async () => ({
      ok: true,
      json: async () => ({
        models: [
          { slug: 'gpt-4o', display_name: 'GPT-4o', visibility: 'list' },
          { slug: 'internal-model', visibility: 'hide' },
        ],
      }),
    });

    const models = await openaiService.listModels({
      fetchImpl: mockFetch,
      baseDir: tmpDir,
      sessionId: session.sessionId,
      forceLocal: true,
    });

    assert.deepEqual(models, [{ slug: 'gpt-4o', display_name: 'GPT-4o' }]);
  });

  it('13. Sends successful Responses API request', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ua-test-'));
    const session = await credentialStore.saveSession(
      {
        sub: 'user_123',
        clientId: 'issued_client_123',
        hostId: 'urn:uuid:test',
        idToken: 'id_123',
        accessToken: 'access_123',
        refreshToken: 'refresh_123',
        expiresAt: Date.now() + 3600 * 1000,
        grantedScopes: ['openid', 'chatgpt.tokens.use.direct'],
      },
      { baseDir: tmpDir, forceLocal: true }
    );

    const mockFetch = async (_url, options) => {
      const body = JSON.parse(options.body);
      assert.equal(body.model, 'gpt-4o');
      assert.deepEqual(body.input, [{ role: 'user', content: 'Hello' }]);
      assert.equal(body.store, false);
      assert.equal(body.stream, true);
      return {
        ok: true,
        json: async () => ({
          model: 'gpt-4o',
          output_text: 'Hello from ChatGPT!',
        }),
      };
    };

    const res = await openaiService.sendMessageToGPT('Hello', 'gpt-4o', {
      fetchImpl: mockFetch,
      baseDir: tmpDir,
      sessionId: session.sessionId,
      forceLocal: true,
    });

    assert.equal(res.success, true);
    assert.equal(res.reply, 'Hello from ChatGPT!');
  });

  it('14. Rejects expired or missing credentials cleanly', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ua-test-'));

    await assert.rejects(
      () => openaiService.getValidAccount({ baseDir: tmpDir, forceLocal: true }),
      /Not connected/
    );
  });

  it('15. Returns sanitized connection status without tokens', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ua-test-'));
    const session = await credentialStore.saveSession(
      {
        sub: 'user_123',
        email: 'user@example.com',
        clientId: 'issued_client_123',
        hostId: 'urn:uuid:test',
        idToken: 'secret_id',
        accessToken: 'secret_access',
        refreshToken: 'secret_refresh',
        expiresAt: Date.now() + 3600 * 1000,
        grantedScopes: ['openid', 'chatgpt.tokens.use.direct'],
      },
      { baseDir: tmpDir, forceLocal: true }
    );

    const status = await openaiService.getAuthenticatedUser({
      baseDir: tmpDir,
      sessionId: session.sessionId,
      forceLocal: true,
    });
    assert.equal(status.authenticated, true);
    assert.equal(status.planUsageEnabled, true);
    assert.equal(status.account.sub, 'user_123');
    assert.equal(status.accessToken, undefined);
    assert.equal(status.refreshToken, undefined);
    assert.equal(status.idToken, undefined);
  });
});
