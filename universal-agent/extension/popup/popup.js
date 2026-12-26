const {
  GET_STATUS,
  INITIATE_AUTH,
  LOGOUT,
  GET_SITE_STATUS,
} = window.AILearningMessages;

const connBadge = document.getElementById('connBadge');
const accountText = document.getElementById('accountText');
const enabledToggle = document.getElementById('enabledToggle');
const siteStatus = document.getElementById('siteStatus');
const strategySelect = document.getElementById('strategySelect');
const backendUrlInput = document.getElementById('backendUrlInput');
const authBtn = document.getElementById('authBtn');
const logoutBtn = document.getElementById('logoutBtn');

async function refreshConnection() {
  const res = await chrome.runtime.sendMessage({ type: GET_STATUS });
  if (res && res.authenticated) {
    connBadge.textContent = 'Connected';
    connBadge.className = 'badge ok';
    accountText.textContent =
      res.account?.email || res.account?.sub || 'ChatGPT connected';
    authBtn.classList.add('hidden');
    logoutBtn.classList.remove('hidden');
  } else {
    connBadge.textContent = 'Not connected';
    connBadge.className = 'badge err';
    accountText.textContent = res?.message || 'Sign in with ChatGPT required';
    authBtn.classList.remove('hidden');
    logoutBtn.classList.add('hidden');
  }
}

function detectSiteFromUrl(urlString) {
  if (!urlString) return null;
  try {
    const { hostname } = new URL(urlString);
    if (hostname === 'chatgpt.com' || hostname === 'chat.openai.com') {
      return 'ChatGPT';
    }
    if (hostname === 'gemini.google.com') {
      return 'Gemini';
    }
    if (hostname === 'claude.ai') {
      return 'Claude';
    }
    return null;
  } catch {
    return null;
  }
}

async function refreshActiveTabStatus() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) {
      siteStatus.textContent = 'Unsupported site';
      return;
    }

    const detectedSite = detectSiteFromUrl(tab.url);
    if (!detectedSite) {
      siteStatus.textContent = 'Unsupported site';
      return;
    }

    try {
      const res = await chrome.tabs.sendMessage(tab.id, { type: GET_SITE_STATUS });
      if (res?.supported) {
        siteStatus.textContent = res.composerFound
          ? `${detectedSite} (Composer Ready)`
          : `${detectedSite} (No composer)`;
        return;
      }
    } catch {
      // Content script not yet injected (e.g., tab opened before extension reload)
    }

    siteStatus.textContent = `${detectedSite} (Reload tab)`;
  } catch {
    siteStatus.textContent = 'Unsupported site';
  }
}

async function init() {
  const settings = await window.AILearningSettings.getSettings();
  enabledToggle.checked = settings.enabled;
  strategySelect.value = settings.strategy;
  backendUrlInput.value = settings.backendUrl;

  await Promise.all([refreshConnection(), refreshActiveTabStatus()]);
}

enabledToggle.addEventListener('change', () => {
  window.AILearningSettings.saveSettings({ enabled: enabledToggle.checked });
});

strategySelect.addEventListener('change', () => {
  window.AILearningSettings.saveSettings({ strategy: strategySelect.value });
});

backendUrlInput.addEventListener('change', () => {
  const url =
    backendUrlInput.value.trim() ||
    window.AILearningSettings.DEFAULT_SETTINGS.backendUrl;
  window.AILearningSettings.saveSettings({ backendUrl: url });
  refreshConnection();
});

authBtn.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: INITIATE_AUTH });
});

logoutBtn.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: LOGOUT });
  await refreshConnection();
});

chrome.tabs.onActivated.addListener(() => {
  refreshActiveTabStatus();
});

chrome.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
  if (tab.active && (changeInfo.url || changeInfo.status === 'complete')) {
    refreshActiveTabStatus();
  }
});

init();
