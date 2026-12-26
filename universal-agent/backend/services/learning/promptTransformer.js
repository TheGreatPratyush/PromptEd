const { getStrategy } = require('./learningStrategies');

/**
 * Transforms an original user prompt into a learning-oriented instruction
 * while preserving the user's original objective, constraints, and code/data.
 */
function transformPrompt(originalPrompt, strategyId) {
  const cleanPrompt = String(originalPrompt || '').trim();
  const strategy = getStrategy(strategyId);

  const transformedPrompt = [
    `[${strategy.name}]`,
    strategy.instructionPrefix,
    '',
    'User request (preserve all constraints, code, and context):',
    cleanPrompt,
  ].join('\n');

  return {
    originalPrompt: cleanPrompt,
    transformedPrompt,
    strategy: strategy.id,
    strategyName: strategy.name,
  };
}

module.exports = {
  transformPrompt,
};
