const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { detectLearningMode } = require('../services/learning/modeDetector');
const { prepareLearningPrompt } = require('../services/learning/learningEngine');
const historyStore = require('../services/learning/historyStore');
const openaiService = require('../services/openaiService');
const credentialStore = require('../services/credentialStore');
const { enhancePrompt } = require('../services/learning/promptEnhancer');

let tmpDir;

describe('AI Learning Layer', () => {
  afterEach(() => {
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
      tmpDir = null;
    }
  });

  it('1. Auto-detects Coding Mode for programming prompts', () => {
    const res = detectLearningMode('Write a binary search implementation in C++.');
    assert.equal(res.strategy, 'coding');
  });

  it('2. Auto-detects Socratic Mode for problem-solving prompts', () => {
    const res = detectLearningMode('How would I prove that sqrt(2) is irrational?');
    assert.equal(res.strategy, 'socratic');
  });

  it('3. Auto-detects Study Mode for conceptual prompts', () => {
    const res = detectLearningMode('What is the difference between TCP and UDP?');
    assert.equal(res.strategy, 'study');
  });

  it('4. Transforms prompt while preserving original prompt and manual strategy', () => {
    const res = prepareLearningPrompt('Explain closures in JavaScript', {
      strategy: 'socratic',
      autoDetect: true,
    });
    assert.equal(res.strategy, 'socratic');
    assert.equal(res.autoDetected, false);
    assert.ok(res.transformedPrompt.includes('Explain closures in JavaScript'));
    assert.ok(res.transformedPrompt.includes('[Socratic Mode]'));
  });

  it('5. Saves, lists, and deletes learning history sessions', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ua-learn-'));
    const saved = await historyStore.saveHistoryItem(
      {
        originalPrompt: 'Implement quicksort',
        transformedPrompt: '[Coding Mode]\n...',
        strategy: 'coding',
        messages: [{ role: 'user', content: 'Implement quicksort' }],
      },
      'local',
      tmpDir
    );

    const list = await historyStore.listHistory('local', tmpDir);
    assert.equal(list.length, 1);
    assert.equal(list[0].id, saved.id);

    const deleted = await historyStore.deleteHistoryItem(saved.id, 'local', tmpDir);
    assert.equal(deleted, true);
    assert.equal((await historyStore.listHistory('local', tmpDir)).length, 0);
  });

  it('6. Persists and updates learning settings', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ua-settings-'));
    const initial = await historyStore.getSettings('local', tmpDir);
    assert.equal(initial.learningModeDefault, true);

    const updated = await historyStore.updateSettings(
      { defaultStrategy: 'socratic', promptPreview: false },
      'local',
      tmpDir
    );
    assert.equal(updated.defaultStrategy, 'socratic');
    assert.equal(updated.promptPreview, false);
  });

  it('7. Preserves multi-turn conversation history in Responses API call', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ua-chat-ctx-'));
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
      assert.equal(body.input.length, 3);
      assert.equal(body.input[0].content, 'Teach me binary search');
      assert.equal(body.input[1].content, 'What is the midpoint?');
      assert.equal(body.input[2].content, 'Give me a hint.');
      return {
        ok: true,
        headers: { get: () => 'application/json' },
        json: async () => ({
          model: 'gpt-6-luna',
          output_text: 'Compare the target with the middle element.',
        }),
      };
    };

    const res = await openaiService.sendMessageToGPT('Give me a hint.', 'gpt-6-luna', {
      fetchImpl: mockFetch,
      baseDir: tmpDir,
      sessionId: session.sessionId,
      forceLocal: true,
      history: [
        { role: 'user', content: 'Teach me binary search' },
        { role: 'assistant', content: 'What is the midpoint?' },
      ],
    });

    assert.equal(res.success, true);
    assert.equal(res.reply, 'Compare the target with the middle element.');
  });

  it('8. Enhances a prompt via Responses API without answering it', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ua-enhance-'));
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

    const mockFetch = async (url) => {
      if (url.includes('/v1/models')) {
        return {
          ok: true,
          json: async () => ({
            models: [{ slug: 'gpt-6-luna', display_name: 'GPT-6-Luna', visibility: 'list' }],
          }),
        };
      }
      return {
        ok: true,
        headers: { get: () => 'application/json' },
        json: async () => ({
          model: 'gpt-6-luna',
          output_text: 'Create a responsive React dashboard with a sidebar, analytics cards, and clean component architecture.',
        }),
      };
    };

    const res = await enhancePrompt(
      { prompt: 'Build a React dashboard.', targetProvider: 'gemini', strategy: 'auto' },
      { fetchImpl: mockFetch, baseDir: tmpDir, sessionId: session.sessionId, forceLocal: true }
    );

    assert.equal(res.success, true);
    assert.equal(res.originalPrompt, 'Build a React dashboard.');
    assert.equal(res.strategy, 'general');
    assert.ok(res.enhancedPrompt.includes('responsive React dashboard'));
  });
});
