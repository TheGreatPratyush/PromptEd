(function (global) {
  global.AILearningAdapters = global.AILearningAdapters || {};

  function isVisibleAndEnabled(el) {
    if (!el || el.disabled) return false;
    const rects = el.getClientRects();
    return rects && rects.length > 0;
  }

  console.log('[AI LEARNING LAYER] ChatGPT adapter initialized');

  global.AILearningAdapters.chatgpt = {
    id: 'chatgpt',
    name: 'ChatGPT',
    matchesHost(hostname) {
      return hostname === 'chatgpt.com' || hostname === 'chat.openai.com';
    },
    findComposer() {
      console.log('[AI LEARNING LAYER] Composer search started');
      const candidates = [
        '#prompt-textarea',
        '[data-testid="prompt-textarea"]',
        'div.ProseMirror[contenteditable="true"]',
        'textarea[name="prompt-textarea"]',
        'form div[contenteditable="true"]',
        'form textarea',
      ];

      for (const selector of candidates) {
        const el = document.querySelector(selector);
        if (isVisibleAndEnabled(el)) {
          console.log('[AI LEARNING LAYER] Composer found', { selector });
          return el;
        }
      }
      return null;
    },
    findSendButton(composer) {
      const form = composer?.closest('form');
      const candidates = [
        form?.querySelector('button[data-testid="send-button"]'),
        document.querySelector('button[data-testid="send-button"]'),
        form?.querySelector('button[aria-label*="Send" i]'),
        document.querySelector('button[aria-label*="Send" i]'),
        form?.querySelector('button[type="submit"]'),
      ];

      for (const btn of candidates) {
        if (btn && isVisibleAndEnabled(btn)) {
          console.log('[AI LEARNING LAYER] Send button found');
          return btn;
        }
      }
      return null;
    },
    getText(composer) {
      if (!composer) return '';
      return composer.tagName === 'TEXTAREA' ? composer.value : composer.innerText;
    },
    setText(composer, text) {
      if (!composer) return;
      console.log('[AI LEARNING LAYER] Updating ChatGPT composer');

      if (composer.tagName === 'TEXTAREA') {
        const nativeSetter = Object.getOwnPropertyDescriptor(
          window.HTMLTextAreaElement.prototype,
          'value'
        )?.set;
        if (nativeSetter) {
          nativeSetter.call(composer, text);
        } else {
          composer.value = text;
        }
        console.log('[AI LEARNING LAYER] Composer DOM updated');
        composer.dispatchEvent(new Event('input', { bubbles: true }));
        composer.dispatchEvent(new Event('change', { bubbles: true }));
        console.log('[AI LEARNING LAYER] Input event dispatched');
      } else {
        composer.focus();
        const selection = window.getSelection();
        if (selection) {
          const range = document.createRange();
          range.selectNodeContents(composer);
          selection.removeAllRanges();
          selection.addRange(range);
        }

        const inserted = document.execCommand('insertText', false, text);
        if (!inserted || composer.innerText.trim() !== text.trim()) {
          composer.textContent = text;
          composer.dispatchEvent(
            new InputEvent('input', {
              bubbles: true,
              inputType: 'insertText',
              data: text,
            })
          );
        }
        console.log('[AI LEARNING LAYER] Composer DOM updated');
        composer.dispatchEvent(new Event('change', { bubbles: true }));
        console.log('[AI LEARNING LAYER] Input event dispatched');
      }
    },
  };
})(window);
