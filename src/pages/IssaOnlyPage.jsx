import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import toast from "react-hot-toast";
import { categories, exams as builtInExams } from "../data/mockData";
import { loadBuiltInExamQuestions } from "../data/examRegistry";
import { getCorrectAnswerIndexes, isMultipleAnswerQuestion } from "../lib/examAnswers";
import { archiveExam, getExamOverride, getExamOverrides, getSubmissionCount, publishExam, resetAllSubmissions, uploadQuestionImage } from "../services/firebaseService";

const courseByCategory = {
  "body-system-iv": { id: "body-system-iv", title: "Body System IV" },
  "life-science-iv": { id: "life-science-final", title: "Life Science Final" },
  pathology: { id: "general-path", title: "General Pathology" }
};

const fieldClass = "mt-2 w-full rounded-xl border border-white/15 bg-slate-950/60 px-4 py-3 text-slate-100 outline-none transition focus:border-cyan-200/70";

function slugify(value) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function cloneExam(exam) {
  return JSON.parse(JSON.stringify(exam));
}

function getQuestionCount(exam) {
  return Number(exam.questionCount) || (Array.isArray(exam.questions) ? exam.questions.length : 0);
}

function validateExamSize(exam) {
  const byteSize = new Blob([JSON.stringify(exam)]).size;
  if (byteSize > 900_000) throw new Error("This exam is too large for one Firestore document.");
}

function readNamedExport(source, exportName) {
  const exportPattern = new RegExp(`export\\s+const\\s+${exportName}\\s*=`);
  if (!exportPattern.test(source)) throw new Error(`${exportName} was not found in the selected file.`);
  const executable = source.replace(exportPattern, `const ${exportName} =`);
  return Function(`"use strict"; ${executable}; return ${exportName};`)();
}

async function buildQuestions(questionsFile, answerFile, examId, examTitle) {
  const [questionSource, answerSource] = await Promise.all([questionsFile.text(), answerFile.text()]);
  const rawQuestions = readNamedExport(questionSource, "QUESTIONS");
  const answerKey = readNamedExport(answerSource, "ANSWER_KEY");

  if (!Array.isArray(rawQuestions) || !Array.isArray(answerKey)) throw new Error("QUESTIONS and ANSWER_KEY must both be arrays.");
  if (rawQuestions.length === 0) throw new Error("The question file is empty.");
  if (rawQuestions.length !== answerKey.length) throw new Error(`Question count (${rawQuestions.length}) does not match answer count (${answerKey.length}).`);

  return rawQuestions.map((question, index) => {
    if (!question?.text || !Array.isArray(question.options) || question.options.length < 2) {
      throw new Error(`Question ${index + 1} is missing text or answer options.`);
    }

    const normalizedOptions = question.options.map((option, optionIndex) => ({
      key: typeof option === "object" ? String(option.key ?? String.fromCharCode(65 + optionIndex)) : String.fromCharCode(65 + optionIndex),
      text: typeof option === "object" ? option.text : option
    }));
    const answer = answerKey[index];
    const optionKeys = normalizedOptions.map((option) => option.key.toUpperCase());
    const answerIndexes = (Array.isArray(answer) ? answer : [answer]).flatMap((value) => {
      if (typeof value === "number") return [value];
      const normalized = String(value).trim().toUpperCase();
      if (optionKeys.includes(normalized)) return [optionKeys.indexOf(normalized)];
      const keys = /[,;|\s]/.test(normalized) ? normalized.split(/[,;|\s]+/) : normalized.split("");
      return keys.filter(Boolean).map((key) => optionKeys.indexOf(key));
    });

    if (answerIndexes.length === 0 || answerIndexes.some((answerIndex) => answerIndex < 0 || answerIndex >= normalizedOptions.length)) {
      throw new Error(`Answer ${index + 1} (${answer}) does not match any option.`);
    }

    const declaredType = String(question.selectionMode || question.type || "").toLowerCase();
    const multiple = ["multiple", "checkbox", "chekbox"].includes(declaredType) || question.multiple === true || answerIndexes.length > 1;

    return {
      id: `${examId}-q${index + 1}`,
      examNo: question.examNo ?? null,
      text: String(question.text),
      options: normalizedOptions.map((option) => String(option.text)),
      ...(multiple
        ? { selectionMode: "multiple", answerIndexes: [...new Set(answerIndexes)].sort((a, b) => a - b) }
        : { selectionMode: "single", answerIndex: answerIndexes[0] }),
      explanation: `Review item imported from ${examTitle}.`,
      imageUrl: /^https?:\/\/|^data:image\//i.test(question.imageUrl || question.image || "") ? (question.imageUrl || question.image) : "",
      imageFileName: question.imageUrl || question.image || ""
    };
  });
}

function mergeExamRecords(overrides) {
  const merged = new Map(builtInExams.map((exam) => [exam.id, { ...exam, published: true, origin: "Built in" }]));
  overrides.forEach((exam) => {
    const base = merged.get(exam.id) || {};
    merged.set(exam.id, { ...base, ...exam, origin: base.id ? "Overridden" : "Firestore" });
  });
  return [...merged.values()].sort((a, b) => a.title.localeCompare(b.title));
}

function ImportExam({ onPublished }) {
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState("life-science-iv");
  const [duration, setDuration] = useState(90);
  const [questionsFile, setQuestionsFile] = useState(null);
  const [answerFile, setAnswerFile] = useState(null);
  const [imageFiles, setImageFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const ready = title.trim() && Number(duration) > 0 && questionsFile && answerFile;

  const upload = async (event) => {
    event.preventDefault();
    if (!ready) return;
    const form = event.currentTarget;
    setBusy(true);

    try {
      const examId = slugify(title) || `exam-${Date.now()}`;
      const course = courseByCategory[categoryId];
      const parsedQuestions = await buildQuestions(questionsFile, answerFile, examId, title.trim());
      const filesByName = new Map(imageFiles.map((file) => [file.name.toLowerCase(), file]));
      const questions = await Promise.all(parsedQuestions.map(async (question) => {
        const { imageFileName, ...cleanQuestion } = question;
        if (cleanQuestion.imageUrl || !imageFileName) return cleanQuestion;

        const file = filesByName.get(String(imageFileName).split(/[\\/]/).pop().toLowerCase());
        if (!file) throw new Error(`Image file not selected: ${imageFileName}`);
        return { ...cleanQuestion, imageUrl: await uploadQuestionImage(file, examId, cleanQuestion.id) };
      }));
      const exam = { id: examId, title: title.trim(), categoryId, courseId: course.id, courseTitle: course.title, duration: Number(duration), questions };
      validateExamSize(exam);
      await publishExam(exam);
      toast.success(`${questions.length} questions published`);
      setTitle("");
      setQuestionsFile(null);
      setAnswerFile(null);
      setImageFiles([]);
      form.reset();
      await onPublished(exam.id);
    } catch (error) {
      toast.error(error.message || "Exam upload failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={upload} className="glass rounded-[2rem] p-6 md:p-9">
      <div className="mb-7">
        <p className="font-mono text-xs uppercase tracking-[0.25em] text-cyan-200">Fast intake</p>
        <h2 className="mt-2 text-2xl font-black">Import a question bank</h2>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <label className="md:col-span-2"><span className="text-sm font-bold">Exam name</span><input required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Life Science Final - 2026" className={fieldClass} /></label>
        <label><span className="text-sm font-bold">Category</span><select value={categoryId} onChange={(event) => setCategoryId(event.target.value)} className={fieldClass}>{categories.map((category) => <option key={category.id} value={category.id}>{category.title}</option>)}</select></label>
        <label><span className="text-sm font-bold">Duration in minutes</span><input type="number" min="1" required value={duration} onChange={(event) => setDuration(event.target.value)} className={fieldClass} /></label>
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <label className="rounded-2xl border border-dashed border-white/20 bg-black/15 p-5 transition hover:border-cyan-200/50"><span className="block text-xs font-bold uppercase tracking-[0.2em] text-cyan-200">Questions</span><span className="mt-2 block text-sm text-slate-300">{questionsFile?.name || "Choose questions.js"}</span><input type="file" accept=".js,text/javascript" required onChange={(event) => setQuestionsFile(event.target.files[0] || null)} className="mt-4 block w-full text-xs text-slate-400 file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-slate-100" /></label>
        <label className="rounded-2xl border border-dashed border-white/20 bg-black/15 p-5 transition hover:border-indigo-200/50"><span className="block text-xs font-bold uppercase tracking-[0.2em] text-indigo-200">Answer key</span><span className="mt-2 block text-sm text-slate-300">{answerFile?.name || "Choose answerKey.js"}</span><input type="file" accept=".js,text/javascript" required onChange={(event) => setAnswerFile(event.target.files[0] || null)} className="mt-4 block w-full text-xs text-slate-400 file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-slate-100" /></label>
        <label className="rounded-2xl border border-dashed border-white/20 bg-black/15 p-5 transition hover:border-emerald-200/50"><span className="block text-xs font-bold uppercase tracking-[0.2em] text-emerald-200">Images (optional)</span><span className="mt-2 block text-sm text-slate-300">{imageFiles.length ? `${imageFiles.length} image files` : "Select question images"}</span><input type="file" accept="image/*" multiple onChange={(event) => setImageFiles([...event.target.files])} className="mt-4 block w-full text-xs text-slate-400 file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-slate-100" /></label>
      </div>
      <div className="mt-7 flex flex-col gap-3 border-t border-white/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-slate-500">Same exam name replaces its existing Firestore version.</p>
        <button disabled={!ready || busy} className="rounded-xl bg-gradient-to-r from-cyan-200 to-blue-300 px-7 py-3 font-black text-slate-950 disabled:opacity-40">{busy ? "Validating..." : "Validate & publish"}</button>
      </div>
    </form>
  );
}

function ExamEditor({ initialExam, onClose, onSaved }) {
  const [exam, setExam] = useState(() => cloneExam(initialExam));
  const [questionIndex, setQuestionIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const question = exam.questions[questionIndex];
  const multipleAnswers = isMultipleAnswerQuestion(question);
  const correctAnswerIndexes = getCorrectAnswerIndexes(question);

  const updateExam = (patch) => setExam((current) => ({ ...current, ...patch }));
  const updateQuestion = (patch) => setExam((current) => ({
    ...current,
    questions: current.questions.map((item, index) => index === questionIndex ? { ...item, ...patch } : item)
  }));
  const updateOption = (optionIndex, value) => updateQuestion({ options: question.options.map((option, index) => index === optionIndex ? value : option) });

  const changeCategory = (categoryId) => {
    const course = courseByCategory[categoryId];
    updateExam({ categoryId, courseId: course.id, courseTitle: course.title });
  };

  const addQuestion = () => {
    const newQuestion = { id: `${exam.id}-q${Date.now()}`, examNo: null, text: "New question", options: ["Option A", "Option B", "Option C", "Option D"], selectionMode: "single", answerIndex: 0, explanation: "", imageUrl: "" };
    setExam((current) => ({ ...current, questions: [...current.questions, newQuestion] }));
    setQuestionIndex(exam.questions.length);
  };

  const deleteQuestion = () => {
    if (exam.questions.length <= 1) return toast.error("An exam must contain at least one question");
    if (!window.confirm(`Delete question ${questionIndex + 1}?`)) return;
    setExam((current) => ({ ...current, questions: current.questions.filter((_, index) => index !== questionIndex) }));
    setQuestionIndex((index) => Math.max(0, index - 1));
  };

  const addOption = () => updateQuestion({ options: [...question.options, `Option ${String.fromCharCode(65 + question.options.length)}`] });
  const removeOption = (optionIndex) => {
    if (question.options.length <= 2) return toast.error("A question needs at least two options");
    const options = question.options.filter((_, index) => index !== optionIndex);
    if (multipleAnswers) {
      const answerIndexes = correctAnswerIndexes
        .filter((index) => index !== optionIndex)
        .map((index) => index > optionIndex ? index - 1 : index);
      updateQuestion({ options, answerIndexes });
    } else {
      const answerIndex = question.answerIndex === optionIndex ? 0 : question.answerIndex > optionIndex ? question.answerIndex - 1 : question.answerIndex;
      updateQuestion({ options, answerIndex });
    }
  };

  const setSelectionMode = (selectionMode) => {
    if (selectionMode === "multiple") {
      updateQuestion({ selectionMode, answerIndexes: correctAnswerIndexes.length ? correctAnswerIndexes : [0] });
    } else {
      updateQuestion({ selectionMode, answerIndex: correctAnswerIndexes[0] ?? 0 });
    }
  };

  const toggleCorrectAnswer = (optionIndex) => {
    if (!multipleAnswers) {
      updateQuestion({ answerIndex: optionIndex });
      return;
    }

    const answerIndexes = correctAnswerIndexes.includes(optionIndex)
      ? correctAnswerIndexes.filter((index) => index !== optionIndex)
      : [...correctAnswerIndexes, optionIndex].sort((a, b) => a - b);
    updateQuestion({ answerIndexes });
  };

  const uploadImage = async (file) => {
    if (!file) return;
    setUploadingImage(true);
    try {
      const imageUrl = await uploadQuestionImage(file, exam.id, question.id);
      updateQuestion({ imageUrl });
      toast.success("Question image uploaded");
    } catch (error) {
      toast.error(error.message || "Could not upload image");
    } finally {
      setUploadingImage(false);
    }
  };

  const save = async () => {
    if (!exam.title.trim() || Number(exam.duration) < 1) return toast.error("Exam name and duration are required");
    if (exam.questions.some((item) => !item.text.trim() || item.options.some((option) => !option.trim()))) return toast.error("Questions and options cannot be empty");
    if (exam.questions.some((item) => {
      const correct = getCorrectAnswerIndexes(item);
      return correct.length === 0 || correct.some((index) => index < 0 || index >= item.options.length);
    })) return toast.error("Every question needs at least one valid correct answer");
    setSaving(true);
    try {
      const cleanExam = { ...exam, title: exam.title.trim(), duration: Number(exam.duration), published: true };
      delete cleanExam.origin;
      validateExamSize(cleanExam);
      await publishExam(cleanExam);
      toast.success("Exam changes saved");
      await onSaved(cleanExam.id);
    } catch (error) {
      toast.error(error.message || "Could not save exam");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="glass rounded-[2rem] p-5 md:p-8">
      <div className="flex flex-col gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div><p className="font-mono text-xs uppercase tracking-[0.22em] text-cyan-200">Editing exam</p><h2 className="mt-2 text-2xl font-black">{exam.title}</h2></div>
        <button type="button" onClick={onClose} className="w-fit rounded-xl border border-white/15 px-4 py-2 text-sm">Close editor</button>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-[1.4fr_0.8fr_0.6fr]">
        <label><span className="text-xs font-bold uppercase tracking-wider text-slate-400">Exam name</span><input value={exam.title} onChange={(event) => updateExam({ title: event.target.value })} className={fieldClass} /></label>
        <label><span className="text-xs font-bold uppercase tracking-wider text-slate-400">Category</span><select value={exam.categoryId} onChange={(event) => changeCategory(event.target.value)} className={fieldClass}>{categories.map((category) => <option key={category.id} value={category.id}>{category.title}</option>)}</select></label>
        <label><span className="text-xs font-bold uppercase tracking-wider text-slate-400">Minutes</span><input type="number" min="1" value={exam.duration} onChange={(event) => updateExam({ duration: event.target.value })} className={fieldClass} /></label>
      </div>

      <div className="mt-8 rounded-2xl border border-white/10 bg-slate-950/35 p-4 md:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <label htmlFor="admin-question-select" className="min-w-0 flex-1"><span className="text-xs font-bold uppercase tracking-wider text-slate-400">Question</span><select id="admin-question-select" value={questionIndex} onChange={(event) => setQuestionIndex(Number(event.target.value))} className={fieldClass}>{exam.questions.map((item, index) => <option key={item.id} value={index}>{index + 1}. {item.text.slice(0, 70)}</option>)}</select></label>
          <div className="flex gap-2"><button type="button" onClick={addQuestion} className="rounded-xl bg-cyan-200 px-4 py-3 text-sm font-bold text-slate-950">+ Add question</button><button type="button" onClick={deleteQuestion} className="rounded-xl border border-rose-300/25 bg-rose-300/10 px-4 py-3 text-sm font-bold text-rose-100">Delete</button></div>
        </div>

        <label htmlFor="admin-question-text" className="mt-5 block"><span className="text-xs font-bold uppercase tracking-wider text-slate-400">Question text</span><textarea id="admin-question-text" rows="4" value={question.text} onChange={(event) => updateQuestion({ text: event.target.value })} className={fieldClass} /></label>
        <label htmlFor="admin-selection-mode" className="mt-5 block max-w-sm"><span className="text-xs font-bold uppercase tracking-wider text-slate-400">Answer type</span><select id="admin-selection-mode" value={multipleAnswers ? "multiple" : "single"} onChange={(event) => setSelectionMode(event.target.value)} className={fieldClass}><option value="single">Single answer (radio)</option><option value="multiple">Multiple answers (checkboxes)</option></select></label>
        <div className="mt-5 rounded-2xl border border-white/10 bg-black/15 p-4">
          <div className="flex flex-col gap-4 md:flex-row md:items-start">
            <div className="flex min-h-36 w-full items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-slate-950/60 md:w-64">
              {question.imageUrl ? <img src={question.imageUrl} alt="Question preview" className="max-h-64 w-full object-contain" /> : <p className="px-4 text-center text-sm text-slate-500">No image attached</p>}
            </div>
            <div className="min-w-0 flex-1">
              <label htmlFor="admin-question-image"><span className="text-xs font-bold uppercase tracking-wider text-slate-400">Image URL</span><input id="admin-question-image" type="url" value={question.imageUrl || ""} onChange={(event) => updateQuestion({ imageUrl: event.target.value })} placeholder="https://..." className={fieldClass} /></label>
              <div className="mt-3 flex flex-wrap gap-2">
                <label className="cursor-pointer rounded-xl bg-emerald-200 px-4 py-2 text-sm font-black text-slate-950"><span>{uploadingImage ? "Uploading..." : "Upload image"}</span><input type="file" accept="image/*" disabled={uploadingImage} onChange={(event) => uploadImage(event.target.files[0])} className="sr-only" /></label>
                {question.imageUrl && <button type="button" onClick={() => updateQuestion({ imageUrl: "" })} className="rounded-xl border border-rose-300/25 px-4 py-2 text-sm font-bold text-rose-100">Remove image</button>}
              </div>
              <p className="mt-3 text-xs text-slate-500">PNG, JPG, WebP, or GIF up to 10 MB.</p>
            </div>
          </div>
        </div>
        <div className="mt-5 space-y-3">
          {question.options.map((option, optionIndex) => (
            <div key={`${question.id}-${optionIndex}`} className={`grid gap-3 rounded-xl border p-3 sm:grid-cols-[auto_1fr_auto] sm:items-center ${correctAnswerIndexes.includes(optionIndex) ? "border-emerald-300/40 bg-emerald-300/[0.06]" : "border-white/10"}`}>
              <label className="flex items-center gap-2 text-xs font-bold text-slate-300"><input type={multipleAnswers ? "checkbox" : "radio"} name={`correct-${question.id}`} checked={correctAnswerIndexes.includes(optionIndex)} onChange={() => toggleCorrectAnswer(optionIndex)} /> Correct</label>
              <input value={option} onChange={(event) => updateOption(optionIndex, event.target.value)} className="w-full rounded-lg border border-white/10 bg-black/25 px-3 py-2 outline-none focus:border-cyan-200/60" />
              <button type="button" onClick={() => removeOption(optionIndex)} className="rounded-lg px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-300/10">Remove</button>
            </div>
          ))}
        </div>
        <button type="button" onClick={addOption} className="mt-4 rounded-xl border border-dashed border-white/20 px-4 py-2 text-sm text-slate-300 hover:border-cyan-200/40">+ Add option</button>
      </div>

      <div className="mt-6 flex justify-end"><button type="button" disabled={saving} onClick={save} className="rounded-xl bg-gradient-to-r from-cyan-200 to-blue-300 px-8 py-3 font-black text-slate-950 disabled:opacity-50">{saving ? "Saving..." : "Save all changes"}</button></div>
    </div>
  );
}

export default function IssaOnlyPage() {
  const [tab, setTab] = useState("manage");
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editingExamData, setEditingExamData] = useState(null);
  const [submissionCount, setSubmissionCount] = useState(null);
  const [resettingSubmissions, setResettingSubmissions] = useState(false);

  const refresh = async (focusId) => {
    setLoading(true);
    try {
      const overrides = await getExamOverrides();
      setRecords(mergeExamRecords(overrides));
      if (focusId) {
        setEditingId(focusId);
        setEditingExamData(null);
        setTab("manage");
      }
    } catch {
      setRecords(mergeExamRecords([]));
      toast.error("Could not load Firestore changes");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    getSubmissionCount()
      .then((count) => {
        if (active) setSubmissionCount(count);
      })
      .catch(() => {
        if (active) setSubmissionCount(null);
      });

    getExamOverrides()
      .then((overrides) => {
        if (active) setRecords(mergeExamRecords(overrides));
      })
      .catch(() => {
        if (active) {
          setRecords(mergeExamRecords([]));
          toast.error("Could not load Firestore changes");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const visibleRecords = useMemo(() => records.filter((exam) => exam.title.toLowerCase().includes(search.toLowerCase())), [records, search]);
  const editingExam = records.find((exam) => exam.id === editingId);

  const openEditor = async (exam) => {
    setEditingId(exam.id);
    setEditingExamData(null);
    try {
      const remote = await getExamOverride(exam.id);
      if (Array.isArray(remote?.questions) && remote.questions.length > 0) {
        setEditingExamData(remote);
        return;
      }

      const questions = await loadBuiltInExamQuestions(exam.id);
      if (Array.isArray(questions) && questions.length > 0) {
        setEditingExamData({ ...exam, questions });
        return;
      }

      toast.error("This exam has no question bank attached.");
      setEditingId(null);
    } catch {
      toast.error("Could not load exam questions");
      setEditingId(null);
    }
  };

  const resetSubmissions = async () => {
    const countLabel = submissionCount === null ? "all saved" : submissionCount;
    if (!window.confirm(`Permanently delete ${countLabel} student submissions? This cannot be undone.`)) return;

    setResettingSubmissions(true);
    try {
      const deleted = await resetAllSubmissions();
      setSubmissionCount(0);
      toast.success(`${deleted} submissions deleted`);
    } catch {
      toast.error("Could not reset submissions. Deploy the latest Firestore rules first.");
    } finally {
      setResettingSubmissions(false);
    }
  };

  const hideExam = async (exam) => {
    if (!window.confirm(`Hide ${exam.title} from the website?`)) return;
    try {
      const cleanExam = cloneExam(exam);
      delete cleanExam.origin;
      await archiveExam(cleanExam);
      if (editingId === exam.id) setEditingId(null);
      await refresh();
      toast.success("Exam hidden from the website");
    } catch {
      toast.error("Could not hide exam");
    }
  };

  const restoreExam = async (exam) => {
    try {
      const cleanExam = cloneExam(exam);
      delete cleanExam.origin;
      await publishExam(cleanExam);
      await refresh(exam.id);
      toast.success("Exam restored");
    } catch {
      toast.error("Could not restore exam");
    }
  };

  return (
    <motion.section initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-7xl">
      <div className="mb-6 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div><p className="font-mono text-xs uppercase tracking-[0.3em] text-cyan-200">HelloTawil control room</p><h1 className="mt-2 text-4xl font-black tracking-tight md:text-5xl">ISSA ADMIN</h1><p className="mt-2 text-sm text-slate-400">Edit exams, timing, placement, questions, and answer keys.</p></div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex w-fit rounded-xl border border-white/10 bg-black/20 p-1">
            <button onClick={() => setTab("manage")} className={`rounded-lg px-4 py-2 text-sm font-bold ${tab === "manage" ? "bg-cyan-200 text-slate-950" : "text-slate-300"}`}>Manage exams</button>
            <button onClick={() => setTab("import")} className={`rounded-lg px-4 py-2 text-sm font-bold ${tab === "import" ? "bg-cyan-200 text-slate-950" : "text-slate-300"}`}>Import exam</button>
          </div>
          <button type="button" onClick={resetSubmissions} disabled={resettingSubmissions || submissionCount === 0} className="rounded-xl border border-rose-300/30 bg-rose-300/10 px-4 py-2.5 text-sm font-black text-rose-100 transition hover:bg-rose-300/20 disabled:cursor-not-allowed disabled:opacity-40">
            {resettingSubmissions ? "Resetting..." : `Reset submissions${submissionCount === null ? "" : ` (${submissionCount})`}`}
          </button>
        </div>
      </div>

      {tab === "import" ? <ImportExam onPublished={refresh} /> : editingId ? (
        editingExamData ? (
          <ExamEditor
            key={editingExamData.id}
            initialExam={editingExamData}
            onClose={() => {
              setEditingId(null);
              setEditingExamData(null);
            }}
            onSaved={async () => {
              await refresh();
              setEditingId(null);
              setEditingExamData(null);
            }}
          />
        ) : (
          <div className="glass rounded-2xl p-8 text-center text-slate-400">Loading {editingExam?.title || "exam"} questions...</div>
        )
      ) : (
        <div className="space-y-5">
          <div className="glass flex flex-col gap-4 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
            <div><p className="text-sm font-bold">{records.filter((exam) => exam.published !== false).length} live exams</p><p className="text-xs text-slate-400">{records.filter((exam) => exam.published === false).length} hidden</p></div>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search exams..." className="w-full rounded-xl border border-white/10 bg-black/25 px-4 py-2.5 outline-none focus:border-cyan-200/60 sm:max-w-sm" />
          </div>
          {loading ? <div className="glass rounded-2xl p-8 text-center text-slate-400">Loading control room...</div> : (
            <div className="grid gap-4 lg:grid-cols-2">
              {visibleRecords.map((exam) => (
                <article key={exam.id} className={`glass rounded-2xl p-5 ${exam.published === false ? "opacity-60" : ""}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-lg font-bold">{exam.title}</p>
                      <p className="mt-1 text-xs text-slate-400">
                        {categories.find((category) => category.id === exam.categoryId)?.title || exam.categoryId} ? {getQuestionCount(exam)} questions ? {exam.duration} min
                      </p>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wider ${exam.published === false ? "bg-rose-300/10 text-rose-200" : "bg-emerald-300/10 text-emerald-200"}`}>
                      {exam.published === false ? "Hidden" : "Live"}
                    </span>
                  </div>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <button onClick={() => openEditor(exam)} className="rounded-lg bg-cyan-200 px-4 py-2 text-xs font-black text-slate-950">Edit everything</button>
                    {exam.published === false ? <button onClick={() => restoreExam(exam)} className="rounded-lg border border-emerald-300/25 px-4 py-2 text-xs font-bold text-emerald-100">Restore</button> : <button onClick={() => hideExam(exam)} className="rounded-lg border border-rose-300/25 px-4 py-2 text-xs font-bold text-rose-100">Hide / Delete</button>}
                    <span className="ml-auto self-center text-[10px] uppercase tracking-wider text-slate-500">{exam.origin}</span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </motion.section>
  );
}
