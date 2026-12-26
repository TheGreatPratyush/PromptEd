(function (global) {
  global.AILearningAdapters = global.AILearningAdapters || {};

  global.AILearningAdapters.gemini = {
    id: 'gemini',
    name: 'Google Gemini',
    matchesHost(hostname) {
      return hostname === 'gemini.google.com';
    },
    findComposer() {
      return (
        document.querySelector('rich-textarea div[contenteditable="true"]') ||
        document.querySelector('div[contenteditable="true"][aria-label*="prompt" i]') ||
        document.querySelector('div[contenteditable="true"][role="textbox"]')
      );
    },
    findSendButton() {
      return (
        document.querySelector('button[aria-label*="Send" i]') ||
        document.querySelector('button.send-button')
      );
    },
    getText(composer) {
      return composer ? composer.innerText : '';
    },
    setText(composer, text) {
      if (!composer) return;
      composer.focus();
      composer.innerText = text;
      composer.dispatchEvent(new InputEvent('input', { bubbles: true, data: text }));
    },
  };
})(window);
