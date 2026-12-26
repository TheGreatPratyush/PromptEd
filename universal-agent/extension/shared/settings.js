(function (global) {
  const DEFAULT_SETTINGS = {
    enabled: true,
    strategy: 'auto',
    backendUrl: 'http://localhost:3001',
  };

  async function getSettings() {
    return chrome.storage.local.get(DEFAULT_SETTINGS);
  }

  async function saveSettings(partial) {
    return chrome.storage.local.set(partial);
  }

  global.AILearningSettings = {
    DEFAULT_SETTINGS,
    getSettings,
    saveSettings,
  };
})(typeof self !== 'undefined' ? self : window);
