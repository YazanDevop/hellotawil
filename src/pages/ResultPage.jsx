import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getCorrectAnswerIndexes, getSelectedAnswerIndexes, isQuestionAnswered, isQuestionCorrect } from "../lib/examAnswers";
import { getAttempt } from "../services/firebaseService";

export default function ResultPage() {
  const { attemptId } = useParams();
  const [attempt, setAttempt] = useState(null);
  const [showReview, setShowReview] = useState(false);

  useEffect(() => {
    getAttempt(attemptId).then(setAttempt);
  }, [attemptId]);

  if (!attempt) return <div className="glass rounded-2xl p-6">Loading result...</div>;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="glass rounded-2xl p-6">
        <h1 className="text-3xl font-bold text-gradient">Final Score: {attempt.percentage}%</h1>
        <p className="mt-2 text-slate-300">{attempt.passed ? "Passed" : "Failed"}</p>
        <div className="mt-5 grid grid-cols-3 gap-3 text-center">
          <div className="rounded-xl bg-emerald-400/10 p-3">Correct: {attempt.correct}</div>
          <div className="rounded-xl bg-rose-400/10 p-3">Wrong: {attempt.wrong}</div>
          <div className="rounded-xl bg-indigo-400/10 p-3">Total: {attempt.total}</div>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setShowReview((value) => !value)}
            className="rounded-xl border border-white/25 px-5 py-2.5 font-semibold text-slate-100 transition hover:bg-white/10"
          >
            Review
          </button>
          <Link to={`/exam/${attempt.examId}`} className="rounded-xl bg-cyan-300 px-5 py-2.5 font-semibold text-slate-950 transition hover:bg-cyan-200">
            Again
          </Link>
          <Link to="/" className="rounded-xl border border-white/25 px-5 py-2.5 font-semibold text-slate-100 transition hover:bg-white/10">
            Home
          </Link>
        </div>
      </div>

      {showReview && (
        <div className="glass rounded-2xl p-6">
          <h2 className="text-2xl font-semibold">Detailed Review</h2>
          <div className="mt-4 space-y-4">
            {attempt.review.map((q, i) => {
              const selected = attempt.answers?.[q.id];
              const selectedIndexes = getSelectedAnswerIndexes(selected);
              const correctIndexes = getCorrectAnswerIndexes(q);
              const ok = isQuestionCorrect(q, selected);

              return (
                <div key={q.id} className="rounded-xl border border-white/15 p-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <p className="font-semibold">{i + 1}. {q.text}</p>
                    <span className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${ok ? "bg-emerald-400/15 text-emerald-200" : "bg-rose-400/15 text-rose-200"}`}>
                      {ok ? "Correct" : "Wrong"}
                    </span>
                  </div>
                  {q.imageUrl && (
                    <figure className="mt-4 overflow-hidden rounded-xl border border-white/10 bg-slate-950/50 p-3">
                      <img src={q.imageUrl} alt={`Question ${i + 1} reference`} loading="lazy" className="mx-auto max-h-96 w-auto max-w-full rounded-lg object-contain" />
                    </figure>
                  )}
                  <div className="mt-4 space-y-2">
                    {q.options.map((option, optionIndex) => {
                      const isCorrect = correctIndexes.includes(optionIndex);
                      const isSelected = selectedIndexes.includes(optionIndex);

                      return (
                        <div
                          key={option}
                          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
                            isCorrect
                              ? "border-emerald-300/45 bg-emerald-300/10 text-emerald-50"
                              : isSelected
                                ? "border-rose-300/40 bg-rose-300/10 text-rose-50"
                                : "border-white/10 bg-white/[0.03] text-slate-300"
                          }`}
                        >
                          <span>{option}</span>
                          <span className="shrink-0 text-base font-bold">
                            {isCorrect ? "✓" : isSelected ? "Your answer" : ""}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  {!isQuestionAnswered(selected) && <p className="mt-3 text-sm text-amber-200">You did not answer this question.</p>}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
