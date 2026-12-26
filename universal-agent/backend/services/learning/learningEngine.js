const { detectLearningMode } = require('./modeDetector');
const { transformPrompt } = require('./promptTransformer');
const { listStrategies, STRATEGIES } = require('./learningStrategies');

/**
 * Orchestrates mode detection and prompt transformation.
 */
function prepareLearningPrompt(originalPrompt, options = {}) {
  const { strategy: requestedStrategy, autoDetect = true } = options;

  let selectedStrategy = requestedStrategy;
  let detectionReason = 'Manually selected by user.';

  if (!selectedStrategy || selectedStrategy === 'auto') {
    if (autoDetect) {
      const detected = detectLearningMode(originalPrompt);
      selectedStrategy = detected.strategy;
      detectionReason = detected.reason;
    } else {
      selectedStrategy = 'explain';
      detectionReason = 'Auto-detection disabled; using default strategy.';
    }
  } else if (!STRATEGIES[selectedStrategy]) {
    selectedStrategy = 'explain';
    detectionReason = 'Unknown strategy requested; falling back to Explain Mode.';
  }

  const result = transformPrompt(originalPrompt, selectedStrategy);

  return {
    ...result,
    autoDetected: !requestedStrategy || requestedStrategy === 'auto',
    detectionReason,
  };
}

module.exports = {
  prepareLearningPrompt,
  listStrategies,
};
