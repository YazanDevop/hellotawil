import { motion } from "framer-motion";
import { categories } from "../../data/mockData";
import { Link } from "react-router-dom";

export default function CategoryCards() {
  return (
    <section className="mx-auto mt-6 grid max-w-6xl gap-6 md:grid-cols-3">
      {categories.map((cat, i) => (
        <motion.div
          key={cat.id}
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: i * 0.1 }}
          whileHover={{ y: -10, rotateX: 2, rotateY: -2 }}
          className="glass card-shine neon-ring flex h-full flex-col rounded-3xl p-6 text-left"
        >
          <h3 className="text-xl font-bold text-cyan-100">{cat.title}</h3>
          <p className="mt-2 text-sm text-slate-300">{cat.subtitle}</p>
          <Link to={`/category/${cat.id}`} className="mt-5 inline-flex w-fit rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950">
            Open Category
          </Link>
        </motion.div>
      ))}
    </section>
  );
}
