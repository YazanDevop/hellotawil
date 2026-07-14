const questionLoaders = {
  "body-quizzes-2022": () => import("./bodyQuizzes2022Questions").then((module) => module.bodyQuizzes2022Questions),
  "life-science-final-2025": () => import("./lifeScienceFinal2025Questions").then((module) => module.lifeScienceFinal2025Questions),
  "life-final-noor-2023": () => import("./lifeFinalNoor2023Questions").then((module) => module.lifeFinalNoor2023Questions),
  "life-retake-noor-2023": () => import("./lifeRetakeNoor2023Questions").then((module) => module.lifeRetakeNoor2023Questions),
  "ls4-last-semester-final-2": () => import("./ls4LastSemesterFinal2Questions").then((module) => module.ls4LastSemesterFinal2Questions),
  "life-final-noor-2022": () => import("./lifeFinalNoor2022Questions").then((module) => module.lifeFinalNoor2022Questions),
  "pathology-advanced": () => import("./pathologyImportedQuestions").then((module) => module.pathologyImportedQuestions)
};

export async function loadBuiltInExamQuestions(examId) {
  const loader = questionLoaders[examId];
  return loader ? loader() : null;
}

export function hasBuiltInQuestionLoader(examId) {
  return Boolean(questionLoaders[examId]);
}
