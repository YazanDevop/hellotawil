import { motion } from "framer-motion";
import { Route, Routes } from "react-router-dom";
import HomePage from "../pages/HomePage";
import CategoryPage from "../pages/CategoryPage";
import ExamPage from "../pages/ExamPage";
import ResultPage from "../pages/ResultPage";
import IssaOnlyPage from "../pages/IssaOnlyPage";

const pageTransition = {
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -24 },
  transition: { duration: 0.35, ease: "easeOut" }
};

export default function AppRoutes() {
  return (
    <main className="relative z-10 min-h-[calc(100vh-140px)] px-4 pb-10 pt-24 md:px-10 lg:px-16">
      <motion.div {...pageTransition}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/category/:categoryId" element={<CategoryPage />} />
          <Route path="/exam/:examId" element={<ExamPage />} />
          <Route path="/results/:attemptId" element={<ResultPage />} />
          <Route path="/issa-only" element={<IssaOnlyPage />} />
        </Routes>
      </motion.div>
    </main>
  );
}
