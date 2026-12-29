importScripts('../shared/messages.js', '../shared/settings.js');

const {
  GET_STATUS,
  INITIATE_AUTH,
  LOGOUT,
  ENHANCE_PROMPT,
} = self.AILearningMessages;

async function fetchBackend(path, options = {}) {
  const settings = await self.AILearningSettings.getSettings();
  const baseUrl = (settings.backendUrl || 'http://localhost:3001').replace(/\/$/, '');
  const { sessionId } = await chrome.storage.local.get({ sessionId: null });

  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };
  if (sessionId) {
    headers.Authorization = `Bearer ${sessionId}`;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 25000);

  try {
    const response = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    });

    const data = await response.json().catch(() => ({}));
    return { ok: response.ok, status: response.status, data };
  } finally {
    clearTimeout(timeoutId);
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') {
    return false;
  }

  if (message.type === GET_STATUS) {
    fetchBackend('/api/auth/status')
      .then((res) => sendResponse({ success: res.ok, ...res.data }))
      .catch(() =>
        sendResponse({
          success: false,
          authenticated: false,
          message: 'Backend unavailable.',
        })
      );
    return true;
  }

  if (message.type === INITIATE_AUTH) {
    fetchBackend('/api/auth/openai')
      .then(async (res) => {
        if (res.ok && res.data?.sessionId) {
          await chrome.storage.local.set({ sessionId: res.data.sessionId });
        }
        if (res.ok && res.data?.authorizationUrl) {
          chrome.tabs.create({ url: res.data.authorizationUrl });
        }
        sendResponse({ success: res.ok, ...res.data });
      })
      .catch(() =>
        sendResponse({
          success: false,
          message: 'Backend unavailable.',
        })
      );
    return true;
  }

  if (message.type === LOGOUT) {
    fetchBackend('/api/auth/logout', { method: 'POST' })
      .then(async (res) => {
        await chrome.storage.local.remove('sessionId');
        sendResponse({ success: res.ok, ...res.data });
      })
      .catch(() =>
        sendResponse({
          success: false,
          message: 'Backend unavailable.',
        })
      );
    return true;
  }

  if (message.type === ENHANCE_PROMPT) {
    const { prompt, targetProvider, strategy } = message.payload || {};
    if (typeof prompt !== 'string' || !prompt.trim()) {
      sendResponse({ success: false, message: 'Empty prompt.' });
      return false;
    }

    fetchBackend('/api/learning/enhance', {
      method: 'POST',
      body: JSON.stringify({
        prompt,
        targetProvider: targetProvider || 'unknown',
        strategy: strategy || 'auto',
      }),
    })
      .then((res) => sendResponse({ ...res.data, success: res.ok && res.data?.success }))
      .catch(() =>
        sendResponse({
          success: false,
          message: 'AI Learning Layer backend is unavailable.',
        })
      );
    return true;
  }

  return false;
});
