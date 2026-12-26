(() => {
  const { ENHANCE_PROMPT, GET_SITE_STATUS } = window.AILearningMessages;
  const DEFAULT_SETTINGS = { enabled: true, strategy: 'auto' };

  let learningEnabled = true;
  let learningStrategy = 'auto';
  let isEnhancing = false;
  let allowProgrammaticSubmit = false;

  chrome.storage.local.get(DEFAULT_SETTINGS, (settings) => {
    learningEnabled = Boolean(settings.enabled);
    learningStrategy = settings.strategy || 'auto';
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    if (changes.enabled) {
      learningEnabled = Boolean(changes.enabled.newValue);
    }
    if (changes.strategy) {
      learningStrategy = changes.strategy.newValue || 'auto';
    }
  });

  function logEvent(eventName, detail = {}) {
    console.log(`[AI LEARNING LAYER] ${eventName}`, detail);
  }

  function showNotice(message, isError = false) {
    const existing = document.getElementById('ai-learning-layer-notice');
    if (existing) existing.remove();

    const banner = document.createElement('div');
    banner.id = 'ai-learning-layer-notice';
    banner.textContent = message;
    Object.assign(banner.style, {
      position: 'fixed',
      bottom: '18px',
      right: '18px',
      zIndex: '999999',
      background: isError ? '#991b1b' : '#171717',
      color: '#ffffff',
      padding: '10px 14px',
      borderRadius: '10px',
      fontSize: '12px',
      fontWeight: '500',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      boxShadow: '0 4px 14px rgba(0,0,0,0.18)',
    });
    document.body.appendChild(banner);
    setTimeout(() => banner.remove(), 4000);
  }

  function blockEventSynchronously(event) {
    event.preventDefault();
    event.stopPropagation();
    if (typeof event.stopImmediatePropagation === 'function') {
      event.stopImmediatePropagation();
    }
  }

  async function enhanceAndSubmit(adapter, composer, originalText) {
    isEnhancing = true;
    showNotice('Enhancing prompt...');
    console.log('[AI LEARNING LAYER] Enhancement request started');
    logEvent('ENHANCEMENT_REQUEST_STARTED', {
      provider: adapter.id,
      strategy: learningStrategy,
    });

    try {
      const response = await chrome.runtime.sendMessage({
        type: ENHANCE_PROMPT,
        payload: {
          prompt: originalText,
          targetProvider: adapter.id,
          strategy: learningStrategy,
        },
      });

      if (!response || !response.success || !response.enhancedPrompt) {
        showNotice(
          response?.message || 'Enhancement failed. Original prompt preserved.',
          true
        );
        return;
      }

      const enhancedText = String(response.enhancedPrompt).trim();
      if (!enhancedText) {
        showNotice('Empty enhanced prompt. Original prompt preserved.', true);
        return;
      }

      logEvent('Enhanced prompt received', {
        provider: adapter.id,
        length: enhancedText.length,
      });

      adapter.setText(composer, enhancedText);

      // Wait for React / ProseMirror to process the input event and synchronize state
      await new Promise((resolve) =>
        requestAnimationFrame(() => setTimeout(resolve, 60))
      );

      const currentText = adapter.getText(composer).trim();
      if (currentText !== enhancedText || currentText === originalText) {
        adapter.setText(composer, originalText);
        showNotice('Could not verify composer replacement. Original prompt preserved.', true);
        return;
      }

      console.log('[AI LEARNING LAYER] Composer value verified');
      showNotice('PROMPT ENHANCED');

      allowProgrammaticSubmit = true;
      console.log('[AI LEARNING LAYER] Submission initiated');
      const sendBtn = adapter.findSendButton(composer);
      if (sendBtn && !sendBtn.disabled) {
        sendBtn.click();
        console.log('[AI LEARNING LAYER] Submitted prompt verified', { via: 'button' });
      } else {
        const form = composer.closest('form');
        if (form) {
          form.requestSubmit();
          console.log('[AI LEARNING LAYER] Submitted prompt verified', { via: 'form' });
        } else {
          showNotice('Send button not found. Please click Send to submit.', true);
        }
      }
    } catch {
      showNotice('Backend unavailable. Original prompt preserved.', true);
    } finally {
      setTimeout(() => {
        allowProgrammaticSubmit = false;
        isEnhancing = false;
      }, 300);
    }
  }

  function handleSyncIntercept(event, adapter) {
    if (allowProgrammaticSubmit) {
      return;
    }

    if (!learningEnabled) {
      return;
    }

    if (isEnhancing) {
      blockEventSynchronously(event);
      return;
    }

    const composer = adapter.findComposer();
    if (!composer) {
      return;
    }

    const originalText = adapter.getText(composer).trim();
    if (!originalText) {
      return;
    }

    blockEventSynchronously(event);
    console.log('[AI LEARNING LAYER] Original prompt captured', { originalText });
    console.log('[AI LEARNING LAYER] Original submission intercepted');

    enhanceAndSubmit(adapter, composer, originalText);
  }

  console.log(`[AI LEARNING LAYER] Content script loaded on ${window.location.hostname}`);

  const activeAdapter = window.AILearningDetector.getActiveAdapter();
  if (!activeAdapter) {
    console.log('[AI LEARNING LAYER] No matching adapter for this hostname.');
    return;
  }

  console.log(`[AI LEARNING LAYER] Content script initialized for ${activeAdapter.name}`);
  console.log('[AI LEARNING LAYER] Submission listener attached');

  let lastComposerPresent = Boolean(activeAdapter.findComposer());
  const observer = new MutationObserver(() => {
    const present = Boolean(activeAdapter.findComposer());
    if (present !== lastComposerPresent) {
      lastComposerPresent = present;
    }
  });
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  }

  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        const composer = activeAdapter.findComposer();
        if (composer && (e.target === composer || composer.contains(e.target))) {
          console.log('[AI LEARNING LAYER] Composer detected & Enter key detected');
          handleSyncIntercept(e, activeAdapter);
        }
      }
    },
    true
  );

  document.addEventListener(
    'click',
    (e) => {
      const composer = activeAdapter.findComposer();
      if (!composer) return;
      const sendBtn = activeAdapter.findSendButton(composer);
      if (sendBtn && (e.target === sendBtn || sendBtn.contains(e.target))) {
        console.log('[AI LEARNING LAYER] Composer detected & Send button detected');
        handleSyncIntercept(e, activeAdapter);
      }
    },
    true
  );

  document.addEventListener(
    'submit',
    (e) => {
      const composer = activeAdapter.findComposer();
      if (composer && e.target && e.target.contains(composer)) {
        handleSyncIntercept(e, activeAdapter);
      }
    },
    true
  );

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === GET_SITE_STATUS) {
      sendResponse({
        supported: true,
        siteName: activeAdapter.name,
        composerFound: Boolean(activeAdapter.findComposer()),
      });
    }
  });
})();
