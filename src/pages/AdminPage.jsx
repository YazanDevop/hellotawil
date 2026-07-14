import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { categories, exams } from "../data/mockData";

export default function AdminPage() {
  const [localCategories, setLocalCategories] = useState(categories);
  const [localExams, setLocalExams] = useState(exams);
  const [newCategory, setNewCategory] = useState("");
  const [newExam, setNewExam] = useState("");

  const chartData = useMemo(() => localCategories.map((c) => ({ name: c.title, exams: localExams.filter((e) => e.categoryId === c.id).length })), [localCategories, localExams]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <h1 className="text-4xl font-bold text-gradient">Admin Dashboard</h1>
      <section className="grid gap-5 lg:grid-cols-2">
        <div className="glass rounded-2xl p-5">
          <h2 className="text-xl font-semibold">Manage Categories</h2>
          <div className="mt-3 flex gap-2">
            <input value={newCategory} onChange={(e) => setNewCategory(e.target.value)} className="glass flex-1 rounded-xl px-3 py-2" placeholder="New category title" />
            <button onClick={() => newCategory && setLocalCategories((p) => [...p, { id: newCategory.toLowerCase().replace(/\s+/g, "-"), title: newCategory, subtitle: "Custom", courses: [] }])} className="rounded-xl bg-cyan-300 px-4 py-2 font-semibold text-slate-950">Add</button>
          </div>
          <div className="mt-4 space-y-2">{localCategories.map((c) => <div key={c.id} className="flex items-center justify-between rounded-xl bg-slate-900/40 px-3 py-2"><span>{c.title}</span><button onClick={() => setLocalCategories((p) => p.filter((x) => x.id !== c.id))} className="text-rose-300">Delete</button></div>)}</div>
        </div>
        <div className="glass rounded-2xl p-5">
          <h2 className="text-xl font-semibold">Manage Exams</h2>
          <div className="mt-3 flex gap-2">
            <input value={newExam} onChange={(e) => setNewExam(e.target.value)} className="glass flex-1 rounded-xl px-3 py-2" placeholder="New exam title" />
            <button onClick={() => newExam && setLocalExams((p) => [...p, { id: Date.now().toString(), title: newExam, duration: 20, categoryId: localCategories[0].id, courseId: "custom", questions: [] }])} className="rounded-xl bg-indigo-400 px-4 py-2 font-semibold text-slate-950">Add</button>
          </div>
          <div className="mt-4 max-h-72 space-y-2 overflow-auto">{localExams.map((e) => <div key={e.id} className="flex items-center justify-between rounded-xl bg-slate-900/40 px-3 py-2"><span>{e.title}</span><button onClick={() => setLocalExams((p) => p.filter((x) => x.id !== e.id))} className="text-rose-300">Delete</button></div>)}</div>
        </div>
      </section>
      <section className="glass rounded-2xl p-5">
        <h2 className="text-xl font-semibold">Dashboard Analytics</h2>
        <div className="mt-4 h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}><CartesianGrid strokeDasharray="3 3" stroke="#334" /><XAxis dataKey="name" stroke="#bbc" /><YAxis stroke="#bbc" /><Tooltip /><Bar dataKey="exams" fill="#30f2ff" radius={[10, 10, 0, 0]} /></BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
