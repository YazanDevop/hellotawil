import { useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useNavigate, useParams } from "react-router-dom";
import { exams } from "../data/mockData";
import { loadBuiltInExamQuestions } from "../data/examRegistry";
import { getCorrectAnswerIndexes, getSelectedAnswerIndexes, isMultipleAnswerQuestion, isQuestionAnswered, isQuestionCorrect } from "../lib/examAnswers";
import { deleteExamDraft, getExamDraft, getExamOverride, saveAttempt, saveExamDraft } from "../services/firebaseService";

function getTextOffset(container, node, offset) {
  const range = document.createRange();
  range.selectNodeContents(container);
  range.setEnd(node, offset);
  return range.toString().length;
}

function normalizeRanges(ranges) {
  return [...ranges]
    .filter((range) => range.end > range.start)
    .sort((a, b) => a.start - b.start)
    .reduce((merged, range) => {
      const last = merged[merged.length - 1];
      if (!last || range.start > last.end) return [...merged, range];
      return [...merged.slice(0, -1), { start: last.start, end: Math.max(last.end, range.end) }];
    }, []);
}

function renderHighlightedText(text, ranges = []) {
  const normalized = normalizeRanges(ranges);
  if (normalized.length === 0) return text;

  const parts = [];
  let cursor = 0;

  normalized.forEach((range, index) => {
    if (range.start > cursor) {
      parts.push(<span key={`plain-${index}`}>{text.slice(cursor, range.start)}</span>);
    }

    parts.push(
      <mark key={`mark-${index}`} className="rounded bg-yellow-300/85 px-1 text-slate-950">
        {text.slice(range.start, range.end)}
      </mark>
    );
    cursor = range.end;
  });

  if (cursor < text.length) {
    parts.push(<span key="plain-end">{text.slice(cursor)}</span>);
  }

  return parts;
}

export default function ExamPage() {
  const { examId } = useParams();
  const localExamMeta = exams.find((exam) => exam.id === examId);
  const [exam, setExam] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function loadExam() {
      setLoading(true);
      try {
        const remote = await getExamOverride(examId);
        if (!active) return;

        if (remote?.published === false) {
          setExam(null);
          return;
        }

        if (Array.isArray(remote?.questions) && remote.questions.length > 0) {
          setExam(remote);
          return;
        }

        if (localExamMeta) {
          const questions = await loadBuiltInExamQuestions(examId);
          if (!active) return;
          setExam(Array.isArray(questions) && questions.length > 0 ? { ...localExamMeta, questions } : null);
          return;
        }

        setExam(null);
      } catch {
        if (!active) return;
        if (localExamMeta) {
          const questions = await loadBuiltInExamQuestions(examId);
          if (active) setExam(Array.isArray(questions) && questions.length > 0 ? { ...localExamMeta, questions } : null);
        } else {
          setExam(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadExam();

    return () => {
      active = false;
    };
  }, [examId, localExamMeta]);

  if (loading) return <div className="glass rounded-2xl p-6">Loading exam...</div>;
  if (!exam) return <div className="glass rounded-2xl p-6">Exam not found.</div>;

  return <ExamRunner key={exam.id} exam={exam} />;
}

function ExamRunner({ exam }) {
  const navigate = useNavigate();
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [highlights, setHighlights] = useState({});
  const [flaggedQuestions, setFlaggedQuestions] = useState({});
  const [remaining, setRemaining] = useState(exam ? exam.duration * 60 : 0);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const questionTextRef = useRef(null);
  const latestDraftRef = useRef(null);
  const draftSaveErrorShownRef = useRef(false);

  useEffect(() => {
    if (!exam || draftLoaded) return;

    getExamDraft(exam.id).then((draft) => {
      if (!draft) {
        setDraftLoaded(true);
        return;
      }

      setStarted(Boolean(draft.started));
      const restoredIndex = Number.isInteger(draft.index) ? draft.index : 0;
      setIndex(Math.min(Math.max(restoredIndex, 0), exam.questions.length - 1));
      setAnswers(draft.answers || {});
      setHighlights(draft.highlights || {});
      setFlaggedQuestions(draft.flaggedQuestions || {});
      setRemaining(Number.isFinite(draft.remaining) ? draft.remaining : exam.duration * 60);
      setDraftLoaded(true);
    }).catch(() => {
      setDraftLoaded(true);
    });
  }, [draftLoaded, exam]);

  useEffect(() => {
    latestDraftRef.current = {
      started,
      index,
      answers,
      highlights,
      flaggedQuestions,
      remaining
    };
  }, [answers, flaggedQuestions, highlights, index, remaining, started]);

  useEffect(() => {
    if (!exam || !draftLoaded) return;

    const timeout = setTimeout(() => {
      saveExamDraft(exam.id, latestDraftRef.current).catch(() => {
        if (!draftSaveErrorShownRef.current) {
          draftSaveErrorShownRef.current = true;
          toast.error("Could not save exam progress");
        }
      });
    }, 900);

    return () => clearTimeout(timeout);
  }, [answers, draftLoaded, exam, flaggedQuestions, highlights, index, started]);

  useEffect(() => {
    if (!exam || !draftLoaded || !started) return;

    const interval = setInterval(() => {
      saveExamDraft(exam.id, latestDraftRef.current).catch(() => {});
    }, 15000);

    return () => clearInterval(interval);
  }, [draftLoaded, exam, started]);

  useEffect(() => {
    if (!started) return;
    const t = setInterval(() => setRemaining((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [started]);

  useEffect(() => {
    if (started && remaining === 0) submit();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining]);

  const safeIndex = Math.min(Math.max(index, 0), exam.questions.length - 1);
  const progress = useMemo(() => ((safeIndex + 1) / exam.questions.length) * 100, [safeIndex, exam.questions.length]);

  const question = exam.questions[safeIndex];
  const isFlagged = Boolean(flaggedQuestions[question.id]);
  const multipleAnswers = isMultipleAnswerQuestion(question);
  const selectedAnswerIndexes = getSelectedAnswerIndexes(answers[question.id]);
  const correctAnswerIndexes = getCorrectAnswerIndexes(question);
  const questionAnswered = isQuestionAnswered(answers[question.id]);
  const currentAnswerIsCorrect = questionAnswered && isQuestionCorrect(question, answers[question.id]);

  const select = (answerIndex) => setAnswers((prev) => {
    if (!multipleAnswers) return { ...prev, [question.id]: answerIndex };

    const selected = getSelectedAnswerIndexes(prev[question.id]);
    const next = selected.includes(answerIndex)
      ? selected.filter((index) => index !== answerIndex)
      : [...selected, answerIndex].sort((a, b) => a - b);
    return { ...prev, [question.id]: next };
  });

  const toggleQuestionFlag = () => {
    setFlaggedQuestions((prev) => ({
      ...prev,
      [question.id]: !prev[question.id]
    }));
  };

  const clearQuestionHighlights = () => {
    setHighlights((prev) => {
      const next = { ...prev };
      delete next[question.id];
      return next;
    });
  };

  const highlightSelectedText = () => {
    const container = questionTextRef.current;
    const selection = window.getSelection();
    if (!container || !selection || selection.rangeCount === 0 || selection.isCollapsed) return;

    const range = selection.getRangeAt(0);
    if (!container.contains(range.commonAncestorContainer)) return;

    const start = getTextOffset(container, range.startContainer, range.startOffset);
    const end = getTextOffset(container, range.endContainer, range.endOffset);

    setHighlights((prev) => ({
      ...prev,
      [question.id]: normalizeRanges([...(prev[question.id] || []), { start: Math.min(start, end), end: Math.max(start, end) }])
    }));

    selection.removeAllRanges();
  };

  async function submit() {
    const correct = exam.questions.filter((q) => isQuestionCorrect(q, answers[q.id])).length;
    const wrong = exam.questions.length - correct;
    const percentage = Math.round((correct / exam.questions.length) * 100);
    const attempt = {
      email: "",
      examId: exam.id,
      examTitle: exam.title,
      answers,
      correct,
      wrong,
      percentage,
      passed: percentage >= 60,
      total: exam.questions.length,
      review: exam.questions,
      highlights,
      flaggedQuestions
    };
    try {
      const id = await saveAttempt(attempt);
      await deleteExamDraft(exam.id);
      toast.success("Exam submitted");
      navigate(`/results/${id}`);
    } catch {
      toast.error("Could not submit. Please check Firebase setup.");
    }
  }

  if (!started) {
    return (
      <div className="mx-auto max-w-xl glass rounded-3xl p-8">
        <h1 className="text-2xl font-bold">{exam.title}</h1>
        <p className="mt-2 text-slate-300">Start the exam directly. No email required.</p>
        <button onClick={() => setStarted(true)} className="mt-4 w-full rounded-xl bg-gradient-to-r from-cyan-300 to-indigo-400 py-3 font-semibold text-slate-950">Start Exam</button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="glass rounded-2xl p-4">
        <div className="mb-3 flex justify-between text-sm"><span>Question {safeIndex + 1}/{exam.questions.length}</span><span>{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}</span></div>
        <div className="h-2 rounded-full bg-slate-700"><div className="h-2 rounded-full bg-gradient-to-r from-cyan-300 to-indigo-400" style={{ width: `${progress}%` }} /></div>
      </div>
      <div className="glass mt-4 rounded-2xl p-6">
        <div className="mb-3 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={toggleQuestionFlag}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              isFlagged
                ? "border-amber-200/60 bg-amber-200/20 text-amber-100"
                : "border-white/20 bg-white/5 text-slate-200 hover:bg-white/10"
            }`}
          >
            {isFlagged ? "Marked for review" : "Mark for review"}
          </button>
          {(highlights[question.id]?.length || 0) > 0 && (
            <button
              type="button"
              onClick={clearQuestionHighlights}
              className="rounded-lg border border-yellow-200/30 bg-yellow-200/10 px-3 py-1.5 text-xs font-semibold text-yellow-100 transition hover:bg-yellow-200/20"
            >
              Clear highlights
            </button>
          )}
        </div>
        <h2
          ref={questionTextRef}
          onMouseUp={highlightSelectedText}
          onTouchEnd={highlightSelectedText}
          className="cursor-text select-text text-xl font-semibold leading-relaxed"
          title="Select text to highlight it"
        >
          {renderHighlightedText(question.text, highlights[question.id])}
        </h2>
        {multipleAnswers && <p className="mt-3 w-fit rounded-full border border-cyan-200/25 bg-cyan-200/10 px-3 py-1 text-xs font-bold text-cyan-100">Select all correct answers</p>}
        {questionAnswered && (
          <div
            className={`mt-4 rounded-2xl border px-4 py-3 text-sm font-bold ${
              currentAnswerIsCorrect
                ? "border-emerald-300/35 bg-emerald-300/12 text-emerald-100"
                : "border-rose-300/35 bg-rose-300/12 text-rose-100"
            }`}
          >
            {currentAnswerIsCorrect ? "Correct answer" : "Wrong answer"}
          </div>
        )}
        {question.imageUrl && (
          <figure className="mt-5 overflow-hidden rounded-2xl border border-white/15 bg-slate-950/55 p-3">
            <img
              src={question.imageUrl}
              alt={`Question ${safeIndex + 1} reference`}
              className="mx-auto max-h-[32rem] w-auto max-w-full rounded-xl object-contain"
            />
          </figure>
        )}
        <div className="mt-4 space-y-3">
          {question.options.map((opt, i) => {
            const selected = selectedAnswerIndexes.includes(i);
            const correct = correctAnswerIndexes.includes(i);
            const reveal = questionAnswered;
            const optionStateClass = reveal && correct
              ? "border-emerald-300/70 bg-emerald-300/16 text-emerald-50 shadow-[0_0_24px_rgba(52,211,153,0.12)]"
              : reveal && selected
                ? "border-rose-300/70 bg-rose-300/14 text-rose-50"
                : selected
                  ? "border-cyan-300 bg-cyan-300/20"
                  : "border-white/20 hover:border-white/40";

            return (
            <label key={`${question.id}-${i}`} className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-left transition ${optionStateClass}`}>
              <input type={multipleAnswers ? "checkbox" : "radio"} name={`answer-${question.id}`} checked={selectedAnswerIndexes.includes(i)} onChange={() => select(i)} className="h-4 w-4 shrink-0 accent-cyan-300" />
              <span>{opt}</span>
              {reveal && correct && <span className="ml-auto shrink-0 rounded-full bg-emerald-300 px-2 py-0.5 text-xs font-black text-emerald-950">✓</span>}
              {reveal && selected && !correct && <span className="ml-auto shrink-0 rounded-full bg-rose-300 px-2 py-0.5 text-xs font-black text-rose-950">✕</span>}
            </label>
            );
          })}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {exam.questions.map((q, i) => {
          const answered = isQuestionAnswered(answers[q.id]);
          const flagged = Boolean(flaggedQuestions[q.id]);

          return (
            <button
              key={q.id}
              onClick={() => setIndex(i)}
              className={`relative h-9 w-9 rounded-lg border text-xs transition ${
                i === safeIndex
                  ? "border-white bg-white text-slate-950"
                  : answered
                    ? "border-cyan-300/50 bg-cyan-300 text-slate-950"
                    : "border-white/10 bg-slate-800 text-slate-300"
              } ${flagged ? "ring-2 ring-amber-300/80" : ""}`}
              title={flagged ? "Marked for review" : `Question ${i + 1}`}
            >
              {i + 1}
              {flagged && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-300 shadow-[0_0_10px_rgba(252,211,77,0.8)]" />}
            </button>
          );
        })}
      </div>
      <div className="mt-5 flex justify-between">
        <button onClick={() => setIndex(Math.max(safeIndex - 1, 0))} className="rounded-xl border border-white/30 px-4 py-2">Previous</button>
        {safeIndex < exam.questions.length - 1 ? <button onClick={() => setIndex(safeIndex + 1)} className="rounded-xl bg-indigo-400 px-4 py-2 text-slate-950">Next</button> : <button onClick={submit} className="rounded-xl bg-gradient-to-r from-cyan-300 to-indigo-400 px-4 py-2 font-semibold text-slate-950">Finish Exam</button>}
      </div>
    </div>
  );
}
