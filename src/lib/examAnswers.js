export function getCorrectAnswerIndexes(question) {
  if (question?.selectionMode === "single") {
    return Number.isInteger(question.answerIndex) ? [question.answerIndex] : [];
  }

  if (question?.selectionMode === "multiple" || Array.isArray(question?.answerIndexes)) {
    return [...new Set(question.answerIndexes || [])].sort((a, b) => a - b);
  }

  return Number.isInteger(question?.answerIndex) ? [question.answerIndex] : [];
}

export function getSelectedAnswerIndexes(answer) {
  if (Array.isArray(answer)) return [...new Set(answer)].sort((a, b) => a - b);
  return Number.isInteger(answer) ? [answer] : [];
}

export function isMultipleAnswerQuestion(question) {
  if (question?.selectionMode === "single") return false;
  return question?.selectionMode === "multiple" || getCorrectAnswerIndexes(question).length > 1;
}

export function isQuestionCorrect(question, answer) {
  const correct = getCorrectAnswerIndexes(question);
  const selected = getSelectedAnswerIndexes(answer);
  return correct.length > 0 && correct.length === selected.length && correct.every((value, index) => value === selected[index]);
}

export function isQuestionAnswered(answer) {
  return getSelectedAnswerIndexes(answer).length > 0;
}
