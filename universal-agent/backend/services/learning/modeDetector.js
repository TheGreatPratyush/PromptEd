const CODING_KEYWORDS = [
  'implement',
  'code',
  'function',
  'algorithm',
  'debug',
  'fix',
  'bug',
  'c++',
  'python',
  'javascript',
  'typescript',
  'java',
  'rust',
  'go',
  'sql',
  'react',
  'api',
  'class',
  'binary search',
  'sort',
  'array',
  'tree',
  'graph',
  '```',
];

const SOCRATIC_KEYWORDS = [
  'solve',
  'problem',
  'puzzle',
  'proof',
  'prove',
  'derive',
  'calculate',
  'homework',
  'exercise',
  'hint',
  'figure out',
  'how would i',
  'why does',
];

const STUDY_KEYWORDS = [
  'study',
  'learn',
  'concept',
  'what is',
  'overview',
  'summarize',
  'summary',
  'notes',
  'flashcard',
  'quiz',
  'compare',
  'difference between',
];

/**
 * Detects the most suitable learning strategy for a given prompt.
 */
function detectLearningMode(prompt) {
  const normalized = String(prompt || '').toLowerCase();

  if (CODING_KEYWORDS.some((kw) => normalized.includes(kw))) {
    return {
      strategy: 'coding',
      reason: 'Detected programming or implementation task.',
    };
  }

  if (SOCRATIC_KEYWORDS.some((kw) => normalized.includes(kw))) {
    return {
      strategy: 'socratic',
      reason: 'Detected problem-solving or reasoning task.',
    };
  }

  if (STUDY_KEYWORDS.some((kw) => normalized.includes(kw))) {
    return {
      strategy: 'study',
      reason: 'Detected conceptual or study-oriented question.',
    };
  }

  return {
    strategy: 'explain',
    reason: 'Defaulting to step-by-step explanation mode.',
  };
}

module.exports = {
  detectLearningMode,
};
