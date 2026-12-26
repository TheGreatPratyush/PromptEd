(function (global) {
  function getActiveAdapter() {
    const hostname = window.location.hostname;
    const adapters = Object.values(global.AILearningAdapters || {});
    return adapters.find((adapter) => adapter.matchesHost(hostname)) || null;
  }

  global.AILearningDetector = {
    getActiveAdapter,
  };
})(window);
