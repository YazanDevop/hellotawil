import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import CategoryCards from "../components/home/CategoryCards";

export default function HomePage() {
  return (
    <div className="mx-auto max-w-7xl space-y-8 text-center">
      <section className="hero-grid glass relative overflow-hidden rounded-3xl p-8 md:p-12">
        <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-3xl text-4xl font-black leading-tight md:text-6xl">
          The <span className="text-gradient">2026 Medical Quiz</span>
        </motion.h1>
        <p className="mx-auto mt-4 max-w-2xl text-slate-300">Powered By Issa Tawil - New Vision University</p>
        <p className="mx-auto mt-2 max-w-2xl text-slate-300">We wish everyone success and the best of luck in the final examinations.</p>
        <div className="mt-8 flex justify-center gap-3">
          <Link to="/category/body-system-iv" className="rounded-xl bg-gradient-to-r from-cyan-300 to-indigo-400 px-5 py-3 font-semibold text-slate-950">Start Now</Link>
        </div>
      </section>
      <CategoryCards />
    </div>
  );
}
