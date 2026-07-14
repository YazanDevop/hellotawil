# Firestore Schema

## users
- email: string
- createdAt: timestamp

## attempts
- email: string
- examId: string
- examTitle: string
- answers: map(questionId -> optionIndex)
- correct: number
- wrong: number
- percentage: number
- passed: boolean
- total: number
- review: array(question)
- createdAt: timestamp
- updatedAt: timestamp

## examDrafts
- studentId: string
- examId: string
- started: boolean
- index: number
- answers: map(questionId -> optionIndex)
- highlights: map(questionId -> array({ start, end }))
- flaggedQuestions: map(questionId -> boolean)
- remaining: number
- updatedAt: timestamp

## categories
- title: string
- subtitle: string
- order: number

## exams
- categoryId: string
- courseId: string
- title: string
- duration: number
- isPublished: boolean

## questions
- examId: string
- text: string
- options: string[]
- answerIndex: number
- explanation: string
- order: number
