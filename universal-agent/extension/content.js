(() => {
  const DEFAULT_CONFIG = {
    learningMode: true,
    strategy: 'auto',
    backendUrl: 'http://localhost:3001',
  };

  let isTransforming = false;

  function findComposer() {
    return (
      document.querySelector('#prompt-textarea') ||
      document.querySelector('textarea[data-id]') ||
      document.querySelector('div[contenteditable="true"]#prompt-textarea')
    );
  }

  function getComposerText(el) {
    if (!el) return '';
    return el.tagName === 'TEXTAREA' ? el.value : el.innerText;
  }

  function setComposerText(el, text) {
    if (!el) return;
    if (el.tagName === 'TEXTAREA') {
      el.value = text;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      el.innerText = text;
      el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text }));
    }
  }

  function showNotice(message) {
    const existing = document.getElementById('ai-learning-layer-notice');
    if (existing) existing.remove();

    const banner = document.createElement('div');
    banner.id = 'ai-learning-layer-notice';
    banner.textContent = `AI Learning Layer: ${message}`;
    Object.assign(banner.style, {
      position: 'fixed',
      bottom: '16px',
      right: '16px',
      zIndex: '999999',
      background: '#171717',
      color: '#ffffff',
      padding: '10px 14px',
      borderRadius: '10px',
      fontSize: '12px',
      boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
    });
    document.body.appendChild(banner);
    setTimeout(() => banner.remove(), 4000);
  }

  async function handleSubmitIntercept(event) {
    if (isTransforming) return;

    const config = await chrome.storage.sync.get(DEFAULT_CONFIG);
    if (!config.learningMode) return;

    const composer = findComposer();
    if (!composer) {
      showNotice('ChatGPT composer not found. Compatibility update may be needed.');
      return;
    }

    const originalText = getComposerText(composer).trim();
    if (!originalText) return;

    event.preventDefault();
    event.stopPropagation();

    isTransforming = true;
    try {
      const baseUrl = (config.backendUrl || DEFAULT_CONFIG.backendUrl).replace(/\/$/, '');
      const res = await fetch(`${baseUrl}/api/learning/transform`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: originalText,
          strategy: config.strategy || 'auto',
          autoDetect: (config.strategy || 'auto') === 'auto',
        }),
      });
      const data = await res.json();
      if (res.ok && data?.transformedPrompt) {
        setComposerText(composer, data.transformedPrompt);
      } else {
        showNotice(data?.message || 'Transformation failed; sending original prompt.');
      }
    } catch {
      showNotice('Backend unreachable; sending original prompt.');
    }

    const form = composer.closest('form');
    const submitBtn = form?.querySelector('button[type="submit"], button[data-testid="send-button"]');
    if (submitBtn) {
      submitBtn.click();
    } else if (form) {
      form.requestSubmit();
    }
    setTimeout(() => {
      isTransforming = false;
    }, 300);
  }

  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        const composer = findComposer();
        if (composer && (e.target === composer || composer.contains(e.target))) {
          handleSubmitIntercept(e);
        }
      }
    },
    true
  );

  document.addEventListener(
    'click',
    (e) => {
      const btn = e.target.closest('button[data-testid="send-button"], button[type="submit"]');
      if (btn && findComposer()) {
        handleSubmitIntercept(e);
      }
    },
    true
  );
})();
