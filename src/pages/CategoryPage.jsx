import { useEffect, useMemo, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { categories, exams } from "../data/mockData";
import { getAttemptsByExam, getExamOverrides } from "../services/firebaseService";

function formatAttemptDate(value) {
  const date = value?.toDate?.() || (value ? new Date(value) : null);
  if (!date || Number.isNaN(date.getTime())) return "Saved attempt";
  return date.toLocaleString();
}

function getQuestionCount(exam) {
  return Number(exam.questionCount) || (Array.isArray(exam.questions) ? exam.questions.length : 0);
}

export default function CategoryPage() {
  const { categoryId } = useParams();
  const [q, setQ] = useState("");
  const [attemptsByExam, setAttemptsByExam] = useState({});
  const [loadingAttemptsByExam, setLoadingAttemptsByExam] = useState({});
  const [openReviews, setOpenReviews] = useState({});
  const [remoteExams, setRemoteExams] = useState([]);
  const [remoteLoading, setRemoteLoading] = useState(true);
  const category = categories.find((c) => c.id === categoryId);

  const allExams = useMemo(() => {
    const merged = new Map(exams.map((exam) => [exam.id, exam]));
    remoteExams.forEach((exam) => {
      if (exam.published === false) merged.delete(exam.id);
      else merged.set(exam.id, exam);
    });
    return [...merged.values()].filter((exam) => exam.categoryId === categoryId);
  }, [categoryId, remoteExams]);

  const filtered = useMemo(() => {
    if (!category) return [];

    const courses = category.courses.map((course) => ({ ...course }));
    allExams.forEach((exam) => {
      if (!courses.some((course) => course.id === exam.courseId)) {
        courses.push({ id: exam.courseId, title: exam.courseTitle || category.title, exams: [] });
      }
    });

    return courses.map((course) => ({
      ...course,
      fullExams: allExams
        .filter((exam) => exam.courseId === course.id)
        .filter((exam) => exam.title.toLowerCase().includes(q.toLowerCase()))
    })).filter((course) => course.fullExams.length > 0 || !q);
  }, [allExams, category, q]);

  useEffect(() => {
    let active = true;

    getExamOverrides(categoryId)
      .then((items) => {
        if (active) setRemoteExams(items);
      })
      .catch(() => {
        if (active) setRemoteExams([]);
      })
      .finally(() => {
        if (active) setRemoteLoading(false);
      });

    return () => {
      active = false;
    };
  }, [categoryId]);

  const toggleReviews = async (examId) => {
    const nextOpen = !openReviews[examId];
    setOpenReviews((prev) => ({ ...prev, [examId]: nextOpen }));

    if (!nextOpen || attemptsByExam[examId] || loadingAttemptsByExam[examId]) return;

    setLoadingAttemptsByExam((prev) => ({ ...prev, [examId]: true }));
    try {
      const attempts = await getAttemptsByExam(examId);
      setAttemptsByExam((prev) => ({ ...prev, [examId]: attempts }));
    } catch {
      setAttemptsByExam((prev) => ({ ...prev, [examId]: [] }));
    } finally {
      setLoadingAttemptsByExam((prev) => ({ ...prev, [examId]: false }));
    }
  };

  if (!category) return <div className="glass rounded-2xl p-8">Category not found.</div>;

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-4xl font-bold text-gradient">{category.title}</h1>
      <p className="mt-2 text-slate-300">Courses / Exams</p>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search exams..." className="glass mt-6 w-full rounded-xl px-4 py-3 outline-none" />
      {remoteLoading && <p className="mt-4 text-sm text-slate-400">Checking for newly published exams...</p>}
      <div className="mt-6 space-y-6">
        {filtered.map((course) => (
          <div key={course.id} className="glass rounded-2xl p-4 sm:p-5">
            <h3 className="text-xl font-semibold">{course.title}</h3>
            <div className="mt-4 grid grid-cols-2 gap-3 max-[360px]:grid-cols-1 lg:grid-cols-3">
              {course.fullExams.map((exam) => {
                const attempts = attemptsByExam[exam.id] || [];
                const reviewsOpen = Boolean(openReviews[exam.id]);
                const attemptsLoading = Boolean(loadingAttemptsByExam[exam.id]);

                return (
                  <article key={exam.id} className="flex min-h-40 flex-col rounded-xl border border-white/[0.06] bg-slate-950/40 p-3 transition hover:-translate-y-0.5 hover:border-cyan-200/20 hover:bg-slate-950/55 sm:p-4">
                    <div className="flex-1">
                      <h4 className="text-sm font-semibold leading-snug sm:text-base">{exam.title}</h4>
                      <p className="mt-2 text-[11px] text-slate-400 sm:text-xs">{getQuestionCount(exam)} questions | {exam.duration} min</p>
                    </div>
                    <div className="mt-4 grid grid-cols-[1fr_auto] gap-2">
                        <button
                          type="button"
                          onClick={() => toggleReviews(exam.id)}
                          className="truncate rounded-lg border border-white/20 px-2 py-2 text-[10px] font-semibold text-slate-200 transition hover:bg-white/10 sm:px-3 sm:text-xs"
                        >
                          Previous reviews
                        </button>
                        <Link to={`/exam/${exam.id}`} className="rounded-lg bg-cyan-300 px-3 py-2 text-[10px] font-semibold text-slate-950 transition hover:bg-cyan-200 sm:text-xs">Start</Link>
                    </div>
                    {reviewsOpen && (
                      <div className="mt-3 space-y-2 border-t border-white/10 pt-3">
                        {attemptsLoading ? (
                          <p className="text-sm text-slate-400">Loading previous attempts...</p>
                        ) : attempts.length === 0 ? (
                          <p className="text-sm text-slate-400">No previous attempts yet.</p>
                        ) : (
                          attempts.map((attempt) => (
                            <Link
                              key={attempt.id}
                              to={`/results/${attempt.id}`}
                              className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-sm transition hover:bg-white/[0.07]"
                            >
                              <span>{formatAttemptDate(attempt.createdAt)}</span>
                              <span className="font-semibold text-cyan-200">{attempt.percentage}%</span>
                            </Link>
                          ))
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
