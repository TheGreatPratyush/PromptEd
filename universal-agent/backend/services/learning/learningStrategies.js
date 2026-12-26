const STRATEGIES = {
  socratic: {
    id: 'socratic',
    name: 'Socratic Mode',
    shortDescription: 'Guides you with questions and progressive hints instead of giving away the answer.',
    instructionPrefix:
      'Use Socratic teaching: do not immediately reveal the final answer. Ask 1-2 guiding questions, give progressive hints, and encourage independent reasoning. Only reveal the complete solution if the user explicitly asks for it.',
  },
  coding: {
    id: 'coding',
    name: 'Coding Mode',
    shortDescription: 'Explains the concept, breaks down the algorithm, and asks you to attempt it first.',
    instructionPrefix:
      'Use Coding Learning Mode: first explain the core programming concept and intuition, then break down the algorithm or pseudocode with hints. Ask the user to attempt the implementation and review their reasoning before showing the complete solution.',
  },
  study: {
    id: 'study',
    name: 'Study Mode',
    shortDescription: 'Breaks topics into manageable concepts with analogies, examples, and quick checks.',
    instructionPrefix:
      'Use Study Mode: break the topic into manageable concepts using simple language, concrete examples, and analogies. Connect related ideas, check understanding with a brief question, and end with a concise summary.',
  },
  explain: {
    id: 'explain',
    name: 'Explain Mode',
    shortDescription: 'Simplifies complex topics step by step and defines unfamiliar terminology.',
    instructionPrefix:
      'Use Explain Mode: simplify the prompt step by step, define any unfamiliar terminology clearly, use practical examples, and match the explanation depth to the user request.',
  },
};

function getStrategy(id) {
  return STRATEGIES[id] || STRATEGIES.explain;
}

function listStrategies() {
  return Object.values(STRATEGIES).map(({ id, name, shortDescription }) => ({
    id,
    name,
    shortDescription,
  }));
}

module.exports = {
  STRATEGIES,
  getStrategy,
  listStrategies,
};
