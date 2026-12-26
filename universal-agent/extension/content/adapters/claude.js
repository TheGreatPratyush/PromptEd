(function (global) {
  global.AILearningAdapters = global.AILearningAdapters || {};

  global.AILearningAdapters.claude = {
    id: 'claude',
    name: 'Claude',
    matchesHost(hostname) {
      return hostname === 'claude.ai';
    },
    findComposer() {
      return (
        document.querySelector('div.ProseMirror[contenteditable="true"]') ||
        document.querySelector('div[contenteditable="true"][data-placeholder]')
      );
    },
    findSendButton() {
      return (
        document.querySelector('button[aria-label*="Send" i]') ||
        document.querySelector('button[type="submit"]')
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
