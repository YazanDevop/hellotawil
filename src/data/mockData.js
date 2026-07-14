export const categories = [
  {
    id: "body-system-iv",
    title: "Body System IV",
    subtitle: "Integrated human systems and advanced diagnostics",
    courses: [
      { id: "body-system-quizzes", title: "Body System Quizzes", exams: ["body-quizzes-2022"] }
    ]
  },
  {
    id: "life-science-iv",
    title: "Life Science IV",
    subtitle: "Molecular pathways and clinical biochemistry",
    courses: [
      {
        id: "life-science-final",
        title: "Life Science Final",
        exams: [
          "life-science-final-2025",
          "life-final-noor-2023",
          "life-retake-noor-2023",
          "ls4-last-semester-final-2",
          "life-final-noor-2022"
        ]
      }
    ]
  },
  {
    id: "pathology",
    title: "Pathology",
    subtitle: "Disease mechanisms, diagnosis, and case interpretation",
    courses: [
      { id: "general-path", title: "General Pathology", exams: ["pathology-advanced"] }
    ]
  }
];

export const exams = [
  {
    id: "body-quizzes-2022",
    title: "Body Quizzes 2022",
    categoryId: "body-system-iv",
    courseId: "body-system-quizzes",
    duration: 150,
    questionCount: 124
  },
  {
    id: "life-science-final-2025",
    title: "Life Science 4 Final - 2025",
    categoryId: "life-science-iv",
    courseId: "life-science-final",
    duration: 120,
    questionCount: 116
  },
  {
    id: "life-final-noor-2023",
    title: "Life Final Noor 2023",
    categoryId: "life-science-iv",
    courseId: "life-science-final",
    duration: 90,
    questionCount: 79
  },
  {
    id: "life-retake-noor-2023",
    title: "Life Retake Noor 2023",
    categoryId: "life-science-iv",
    courseId: "life-science-final",
    duration: 75,
    questionCount: 60
  },
  {
    id: "ls4-last-semester-final-2",
    title: "LS4 Last Semester Final 2",
    categoryId: "life-science-iv",
    courseId: "life-science-final",
    duration: 180,
    questionCount: 154
  },
  {
    id: "life-final-noor-2022",
    title: "Life Final Noor 2022",
    categoryId: "life-science-iv",
    courseId: "life-science-final",
    duration: 90,
    questionCount: 76
  },
  {
    id: "pathology-advanced",
    title: "Pathology MidTerm II - 18-6-2024",
    categoryId: "pathology",
    courseId: "general-path",
    duration: 60,
    questionCount: 40
  }
];

export const leaderboardSeed = [
  { name: "A. Rahman", score: 97 },
  { name: "L. Garcia", score: 95 },
  { name: "M. Chen", score: 93 },
  { name: "R. Ali", score: 91 }
];
