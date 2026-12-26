const API_BASE = '/api';

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = {
      success: false,
      message: 'Received an invalid response from the server.',
    };
  }

  return {
    ok: response.ok,
    status: response.status,
    data,
  };
}

export function getAuthStatus() {
  return request('/auth/status');
}

export function initiateOpenAIAuth() {
  return request('/auth/openai');
}

export function logout() {
  return request('/auth/logout', {
    method: 'POST',
  });
}

export function getModels() {
  return request('/chat/models');
}

export function sendChatMessage(message, model, history = []) {
  return request('/chat', {
    method: 'POST',
    body: JSON.stringify({ message, model, history }),
  });
}

export function getLearningStrategies() {
  return request('/learning/strategies');
}

export function transformPrompt(prompt, strategy, autoDetect) {
  return request('/learning/transform', {
    method: 'POST',
    body: JSON.stringify({ prompt, strategy, autoDetect }),
  });
}

export function getLearningHistory() {
  return request('/learning/history');
}

export function saveLearningSession(session) {
  return request('/learning/history', {
    method: 'POST',
    body: JSON.stringify(session),
  });
}

export function deleteLearningSession(id) {
  return request(`/learning/history/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function getLearningSettings() {
  return request('/learning/settings');
}

export function updateLearningSettings(settings) {
  return request('/learning/settings', {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
}
