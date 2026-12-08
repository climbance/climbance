// a question's kind as a learner reads it; a kind not named here reads raw
const KIND_LABEL: Record<string, string> = {
  principle: 'Principle',
  output: 'Predict the output',
  pattern: 'Choose the approach',
  debug: 'Find the bug',
  trace: 'Read a trace',
};
export const kindLabel = (kind: string) => KIND_LABEL[kind] ?? kind;
