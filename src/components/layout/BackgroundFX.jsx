import { motion } from "framer-motion";

export default function BackgroundFX() {
  return (
    <>
      <div className="pointer-events-none fixed inset-0 -z-20 bg-[linear-gradient(135deg,rgba(15,23,42,0.96),rgba(8,13,20,0.98)),radial-gradient(circle_at_50%_0%,rgba(148,163,184,0.14),transparent_45%)]" />
      <div className="float-particles fixed inset-0 -z-10">
        {Array.from({ length: 10 }).map((_, i) => (
          <span key={i} style={{ left: `${(i * 11) % 100}%`, width: `${6 + (i % 4) * 5}px`, height: `${6 + (i % 4) * 5}px`, animationDuration: `${20 + i * 2}s`, animationDelay: `${-i * 1.1}s` }} />
        ))}
      </div>
      <motion.div animate={{ rotate: 360 }} transition={{ duration: 90, repeat: Infinity, ease: "linear" }} className="pointer-events-none fixed -left-28 top-1/3 -z-10 h-80 w-80 rounded-full border border-slate-300/10" />
    </>
  );
}
