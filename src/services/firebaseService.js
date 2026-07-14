import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously } from "firebase/auth";
import { addDoc, collection, deleteDoc, doc, getCountFromServer, getDoc, getDocs, getFirestore, limit, orderBy, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from "firebase/firestore";
import { getDownloadURL, getStorage, ref as storageRef, uploadBytes } from "firebase/storage";
import firebaseConfig from "../lib/firebaseConfig";

const hasFirebaseConfig = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId
);

let auth = null;
let db = null;
let storage = null;

if (hasFirebaseConfig) {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  storage = getStorage(app);
} else {
  console.warn("Firebase config is missing. Firestore persistence is disabled.");
}

export { auth, db };

export async function uploadQuestionImage(file, examId, questionId) {
  if (!hasFirebaseConfig || !storage) throw new Error("Firebase Storage is not configured.");
  if (!file?.type?.startsWith("image/")) throw new Error("Please choose a valid image file.");
  if (file.size > 10 * 1024 * 1024) throw new Error("Question images must be smaller than 10 MB.");

  const safeName = file.name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
  const path = `exam-images/${examId}/${questionId}-${Date.now()}-${safeName}`;
  const imageRef = storageRef(storage, path);
  await uploadBytes(imageRef, file, {
    contentType: file.type,
    cacheControl: "public,max-age=31536000"
  });
  return getDownloadURL(imageRef);
}

export async function publishExam(exam) {
  if (!hasFirebaseConfig) throw new Error("Firebase configuration is missing.");
  const { questions = [], ...metadata } = exam;
  const questionCount = Array.isArray(questions) ? questions.length : Number(metadata.questionCount) || 0;

  await setDoc(doc(db, "exams", exam.id), {
    ...metadata,
    questionCount,
    published: true,
    updatedAt: serverTimestamp()
  });

  if (Array.isArray(questions) && questions.length > 0) {
    await setDoc(doc(db, "examQuestions", exam.id), {
      examId: exam.id,
      questions,
      updatedAt: serverTimestamp()
    });
  }

  return exam.id;
}

export async function archiveExam(exam) {
  if (!hasFirebaseConfig) throw new Error("Firebase configuration is missing.");
  const { questions = [], ...metadata } = exam;

  await setDoc(doc(db, "exams", exam.id), {
    ...metadata,
    questionCount: Array.isArray(questions) ? questions.length : Number(metadata.questionCount) || 0,
    published: false,
    updatedAt: serverTimestamp()
  });
}

export async function getExamOverrides(categoryId) {
  if (!hasFirebaseConfig) return [];

  const constraints = categoryId ? [where("categoryId", "==", categoryId)] : [];
  const result = await getDocs(query(collection(db, "exams"), ...constraints));

  return result.docs.map((item) => {
    const data = item.data();
    const questionCount = Array.isArray(data.questions) ? data.questions.length : Number(data.questionCount) || 0;
    const { questions, ...metadata } = data;
    return { id: item.id, ...metadata, questionCount };
  });
}

export async function getPublishedExams(categoryId) {
  const exams = await getExamOverrides(categoryId);
  return exams.filter((exam) => exam.published !== false && Array.isArray(exam.questions));
}

export async function getExamOverride(examId) {
  if (!hasFirebaseConfig) return null;

  const snap = await getDoc(doc(db, "exams", examId));
  if (!snap.exists()) return null;
  const data = snap.data();
  const questionsSnap = await getDoc(doc(db, "examQuestions", examId));
  const questions = questionsSnap.exists() ? questionsSnap.data().questions : data.questions;
  const { questions: legacyQuestions, ...metadata } = data;
  return {
    id: snap.id,
    ...metadata,
    questionCount: Array.isArray(questions) ? questions.length : Number(metadata.questionCount) || 0,
    questions: Array.isArray(questions) ? questions : legacyQuestions
  };
}

export async function getPublishedExam(examId) {
  const exam = await getExamOverride(examId);
  return exam?.published === false ? null : exam;
}

async function getStudentId() {
  if (!hasFirebaseConfig) return null;

  if (!auth.currentUser) {
    await signInAnonymously(auth);
  }

  return auth.currentUser?.uid || null;
}

export async function signInWithEmailOnly(email) {
  if (!hasFirebaseConfig) {
    return `local-${email}-${Date.now()}`;
  }
  await signInAnonymously(auth);
  const userRef = await addDoc(collection(db, "users"), { email, createdAt: serverTimestamp() });
  return userRef.id;
}

export async function saveAttempt(attempt) {
  if (!hasFirebaseConfig) {
    throw new Error("Firebase config is required to save attempts.");
  }
  const studentId = await getStudentId();
  if (!studentId) {
    throw new Error("Anonymous authentication is required to save attempts.");
  }

  const ref = await addDoc(collection(db, "attempts"), { ...attempt, studentId, createdAt: serverTimestamp() });
  return ref.id;
}

export async function getSubmissionCount() {
  if (!hasFirebaseConfig) return 0;
  const snapshot = await getCountFromServer(collection(db, "attempts"));
  return snapshot.data().count;
}

export async function resetAllSubmissions() {
  if (!hasFirebaseConfig) throw new Error("Firebase configuration is missing.");

  let deleted = 0;
  while (true) {
    const snapshot = await getDocs(query(collection(db, "attempts"), limit(400)));
    if (snapshot.empty) break;

    const batch = writeBatch(db);
    snapshot.docs.forEach((attempt) => batch.delete(attempt.ref));
    await batch.commit();
    deleted += snapshot.size;
  }

  return deleted;
}

export async function saveExamDraft(examId, draft) {
  const studentId = await getStudentId();
  if (!studentId) return false;

  const payload = { ...draft, examId, studentId };

  await setDoc(
    doc(db, "examDrafts", `${studentId}_${examId}`),
    { ...payload, updatedAt: serverTimestamp() },
    { merge: true }
  );
  return true;
}

export async function getExamDraft(examId) {
  const studentId = await getStudentId();
  if (!studentId) return null;

  const snap = await getDoc(doc(db, "examDrafts", `${studentId}_${examId}`));
  if (snap.exists()) return snap.data();

  return null;
}

export async function deleteExamDraft(examId) {
  const studentId = await getStudentId();
  if (!studentId) return false;

  await deleteDoc(doc(db, "examDrafts", `${studentId}_${examId}`));
  return true;
}

export async function updateAttempt(id, data) {
  if (!hasFirebaseConfig) {
    throw new Error("Firebase config is required to update attempts.");
  }
  await updateDoc(doc(db, "attempts", id), { ...data, updatedAt: serverTimestamp() });
}

export async function getAttempt(id) {
  if (!hasFirebaseConfig) {
    return null;
  }
  const snap = await getDoc(doc(db, "attempts", id));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function getAttemptsByEmail(email) {
  if (!hasFirebaseConfig) {
    return [];
  }
  const q = query(collection(db, "attempts"), where("email", "==", email), orderBy("createdAt", "desc"), limit(20));
  const result = await getDocs(q);
  return result.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function getAttemptsByExam(examId) {
  if (!hasFirebaseConfig) return [];

  const studentId = await getStudentId();
  if (!studentId) return [];

  const q = query(collection(db, "attempts"), where("studentId", "==", studentId), limit(50));
  const result = await getDocs(q);

  return result.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((attempt) => attempt.examId === examId)
    .sort((a, b) => {
      const aTime = a.createdAt?.toMillis?.() || 0;
      const bTime = b.createdAt?.toMillis?.() || 0;
      return bTime - aTime;
    });
}
