const openaiService = require('../openaiService');

const ENHANCE_STRATEGIES = {
  auto: 'Improve clarity, specificity, and structure while preserving the user’s exact intent, constraints, code, and requested format.',
  coding: 'Improve this programming prompt with clear technical requirements, edge cases, language/framework constraints, and expected output structure.',
  study: 'Improve this learning prompt to request clear explanations, examples, analogies, and a concise summary while preserving the user’s topic.',
  research: 'Improve this research prompt to specify scope, evidence expectations, comparisons, and structured synthesis.',
  writing: 'Improve this writing prompt with clear audience, tone, structure, and formatting constraints while preserving the user’s message.',
  socratic: 'Reframe this problem-solving prompt as a guided learning request that asks for hints and step-by-step reasoning before revealing the full answer.',
};

/**
 * Uses the authenticated user's ChatGPT plan-sharing integration (Responses API)
 * to enhance a prompt without answering the user's original question.
 */
async function enhancePrompt({ prompt, targetProvider = 'unknown', strategy = 'auto' }, deps = {}) {
  const cleanPrompt = String(prompt || '').trim();
  if (!cleanPrompt) {
    const err = new Error('Prompt must be a non-empty string.');
    err.statusCode = 400;
    throw err;
  }

  const chosenStrategy = ENHANCE_STRATEGIES[strategy] ? strategy : 'auto';
  const strategyInstruction = ENHANCE_STRATEGIES[chosenStrategy];

  const models = await openaiService.listModels(deps);
  if (!Array.isArray(models) || models.length === 0) {
    const err = new Error('No available models found for your connected ChatGPT account.');
    err.statusCode = 502;
    throw err;
  }

  const modelSlug = models[0].slug;
  const enhancerInstruction = [
    'You are a prompt-enhancement assistant. Your ONLY job is to rewrite and improve the user’s prompt.',
    'Do NOT answer the user’s question. Return ONLY the improved prompt text with no preamble, quotes, or commentary.',
    `Target AI website: ${targetProvider}.`,
    `Strategy (${chosenStrategy}): ${strategyInstruction}`,
    'Preserve the user’s original intent, constraints, programming language, supplied code/data, and requested format.',
    '',
    'Original prompt:',
    cleanPrompt,
  ].join('\n');

  const result = await openaiService.sendMessageToGPT(enhancerInstruction, modelSlug, deps);
  const enhancedPrompt = String(result?.reply || '').trim();

  if (!enhancedPrompt) {
    const err = new Error('Prompt enhancement returned an empty response.');
    err.statusCode = 502;
    throw err;
  }

  return {
    success: true,
    originalPrompt: cleanPrompt,
    enhancedPrompt,
    strategy: chosenStrategy === 'auto' ? 'general' : chosenStrategy,
  };
}

module.exports = {
  enhancePrompt,
  ENHANCE_STRATEGIES,
};
