import { motion } from "framer-motion";

export default function StatsSection() {
  const stats = [
    ["Active Exams", "0"],
    ["Medical Students", "0"],
    ["Avg Success Rate", "0%"],
    ["Daily Attempts", "0"]
  ];
  return (
    <section className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {stats.map(([label, value], i) => (
        <motion.div key={label} whileHover={{ scale: 1.03 }} className="glass rounded-2xl p-5 text-center">
          <div className="text-3xl font-bold text-gradient">{value}</div>
          <div className="mt-2 text-sm text-slate-300">{label}</div>
        </motion.div>
      ))}
    </section>
  );
}
