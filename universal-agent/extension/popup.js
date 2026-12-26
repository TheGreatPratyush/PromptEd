const DEFAULT_CONFIG = {
  learningMode: true,
  strategy: 'auto',
  backendUrl: 'http://localhost:3001',
};

const learningModeToggle = document.getElementById('learningModeToggle');
const strategySelect = document.getElementById('strategySelect');
const backendUrlInput = document.getElementById('backendUrlInput');
const backendStatus = document.getElementById('backendStatus');
const testPromptInput = document.getElementById('testPromptInput');
const transformBtn = document.getElementById('transformBtn');
const transformOutput = document.getElementById('transformOutput');

async function checkBackend(url) {
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/api/health`);
    if (res.ok) {
      backendStatus.textContent = 'Connected';
      backendStatus.className = 'badge ok';
      return;
    }
  } catch {
    // Offline
  }
  backendStatus.textContent = 'Offline';
  backendStatus.className = 'badge err';
}

chrome.storage.sync.get(DEFAULT_CONFIG, (config) => {
  learningModeToggle.checked = config.learningMode;
  strategySelect.value = config.strategy;
  backendUrlInput.value = config.backendUrl;
  checkBackend(config.backendUrl);
});

learningModeToggle.addEventListener('change', () => {
  chrome.storage.sync.set({ learningMode: learningModeToggle.checked });
});

strategySelect.addEventListener('change', () => {
  chrome.storage.sync.set({ strategy: strategySelect.value });
});

backendUrlInput.addEventListener('change', () => {
  const url = backendUrlInput.value.trim() || DEFAULT_CONFIG.backendUrl;
  chrome.storage.sync.set({ backendUrl: url });
  checkBackend(url);
});

transformBtn.addEventListener('click', async () => {
  const prompt = testPromptInput.value.trim();
  if (!prompt) return;

  const url = (backendUrlInput.value.trim() || DEFAULT_CONFIG.backendUrl).replace(/\/$/, '');
  transformOutput.classList.remove('hidden');
  transformOutput.textContent = 'Transforming...';

  try {
    const res = await fetch(`${url}/api/learning/transform`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        strategy: strategySelect.value,
        autoDetect: strategySelect.value === 'auto',
      }),
    });
    const data = await res.json();
    transformOutput.textContent = data.transformedPrompt || data.message || 'Error';
  } catch {
    transformOutput.textContent = 'Could not reach AI Learning Layer backend.';
  }
});
