const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const { encryptJson, decryptJson } = require('../services/crypto');
const credentialStore = require('../services/credentialStore');
const historyStore = require('../services/learning/historyStore');
const openaiService = require('../services/openaiService');

let tmpDir;

describe('Multi-User Production Isolation & Security', () => {
  afterEach(() => {
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
      tmpDir = null;
    }
  });

  it('1. Encrypts and decrypts tokens using AES-256-GCM', () => {
    const key = crypto.randomBytes(32).toString('hex');
    const payload = { accessToken: 'secret_access', refreshToken: 'secret_refresh' };
    const encrypted = encryptJson(payload, key);

    assert.ok(!encrypted.includes('secret_access'));
    assert.ok(!encrypted.includes('secret_refresh'));

    const decrypted = decryptJson(encrypted, key);
    assert.deepEqual(decrypted, payload);

    const wrongKey = crypto.randomBytes(32).toString('hex');
    assert.throws(() => decryptJson(encrypted, wrongKey));
  });

  it('2. Isolates two independent users and prevents cross-user access', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ua-multi-'));

    const userA = await credentialStore.saveSession(
      {
        sub: 'user_A',
        email: 'a@example.com',
        clientId: 'client_A',
        idToken: 'id_A',
        accessToken: 'access_A',
        refreshToken: 'refresh_A',
        expiresAt: Date.now() + 3600 * 1000,
        grantedScopes: ['openid', 'chatgpt.tokens.use.direct'],
      },
      { baseDir: tmpDir, forceLocal: true }
    );

    const userB = await credentialStore.saveSession(
      {
        sub: 'user_B',
        email: 'b@example.com',
        clientId: 'client_B',
        idToken: 'id_B',
        accessToken: 'access_B',
        refreshToken: 'refresh_B',
        expiresAt: Date.now() + 3600 * 1000,
        grantedScopes: ['openid'],
      },
      { baseDir: tmpDir, forceLocal: true }
    );

    assert.notEqual(userA.sessionId, userB.sessionId);

    const statusA = await openaiService.getAuthenticatedUser({
      sessionId: userA.sessionId,
      baseDir: tmpDir,
      forceLocal: true,
    });
    const statusB = await openaiService.getAuthenticatedUser({
      sessionId: userB.sessionId,
      baseDir: tmpDir,
      forceLocal: true,
    });

    assert.equal(statusA.account.sub, 'user_A');
    assert.equal(statusA.planUsageEnabled, true);
    assert.equal(statusB.account.sub, 'user_B');
    assert.equal(statusB.planUsageEnabled, false);
  });

  it('3. Revokes session on logout without affecting other users', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ua-logout-'));

    const userA = await credentialStore.saveSession(
      {
        sub: 'user_A',
        clientId: 'client_A',
        idToken: 'id_A',
        accessToken: 'access_A',
        expiresAt: Date.now() + 3600 * 1000,
        grantedScopes: ['openid'],
      },
      { baseDir: tmpDir, forceLocal: true }
    );

    const userB = await credentialStore.saveSession(
      {
        sub: 'user_B',
        clientId: 'client_B',
        idToken: 'id_B',
        accessToken: 'access_B',
        expiresAt: Date.now() + 3600 * 1000,
        grantedScopes: ['openid'],
      },
      { baseDir: tmpDir, forceLocal: true }
    );

    await openaiService.logoutUser({
      sessionId: userA.sessionId,
      baseDir: tmpDir,
      forceLocal: true,
    });

    const statusA = await openaiService.getAuthenticatedUser({
      sessionId: userA.sessionId,
      baseDir: tmpDir,
      forceLocal: true,
    });
    const statusB = await openaiService.getAuthenticatedUser({
      sessionId: userB.sessionId,
      baseDir: tmpDir,
      forceLocal: true,
    });

    assert.equal(statusA.authenticated, false);
    assert.equal(statusB.authenticated, true);
  });

  it('4. Prevents concurrent refresh races for the same session', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ua-refresh-race-'));

    const account = await credentialStore.saveSession(
      {
        sub: 'user_A',
        clientId: 'client_A',
        idToken: 'id_old',
        accessToken: 'access_old',
        refreshToken: 'refresh_old',
        expiresAt: Date.now() - 1000,
        grantedScopes: ['openid', 'chatgpt.tokens.use.direct'],
      },
      { baseDir: tmpDir, forceLocal: true }
    );

    let fetchCount = 0;
    const mockFetch = async () => {
      fetchCount += 1;
      await new Promise((r) => setTimeout(r, 20));
      return {
        ok: true,
        json: async () => ({
          access_token: 'access_new',
          refresh_token: 'refresh_new',
          expires_in: 3600,
        }),
      };
    };

    const [r1, r2] = await Promise.all([
      openaiService.refreshAccessToken(account, {
        fetchImpl: mockFetch,
        baseDir: tmpDir,
        forceLocal: true,
      }),
      openaiService.refreshAccessToken(account, {
        fetchImpl: mockFetch,
        baseDir: tmpDir,
        forceLocal: true,
      }),
    ]);

    assert.equal(fetchCount, 1);
    assert.equal(r1.accessToken, 'access_new');
    assert.equal(r2.accessToken, 'access_new');
  });

  it('5. Isolates learning history per user_sub', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ua-hist-iso-'));

    await historyStore.saveHistoryItem(
      { originalPrompt: 'User A prompt', strategy: 'coding' },
      'user_A',
      tmpDir
    );
    await historyStore.saveHistoryItem(
      { originalPrompt: 'User B prompt', strategy: 'socratic' },
      'user_B',
      tmpDir
    );

    const histA = await historyStore.listHistory('user_A', tmpDir);
    const histB = await historyStore.listHistory('user_B', tmpDir);

    assert.equal(histA.length, 1);
    assert.equal(histA[0].originalPrompt, 'User A prompt');
    assert.equal(histB.length, 1);
    assert.equal(histB[0].originalPrompt, 'User B prompt');
  });
});
