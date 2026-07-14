import { BeakerIcon } from "@heroicons/react/24/solid";
import { NavLink } from "react-router-dom";

const items = [
  { to: "/", label: "Home" }
];

export default function Navbar() {
  return (
    <header className="fixed left-0 right-0 top-0 z-40 px-4 pt-3 md:px-10">
      <nav className="glass mx-auto flex max-w-7xl items-center justify-between rounded-2xl px-5 py-3">
        <NavLink to="/" className="flex items-center gap-2 text-lg font-semibold">
          <BeakerIcon className="h-6 w-6 text-cyan-300" />
          <span className="text-gradient">HelloTawil</span>
        </NavLink>
        <div className="flex items-center gap-2 text-sm text-slate-200">
          {items.map((item) => (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => `rounded-lg px-3 py-1.5 transition ${isActive ? "bg-slate-200/20" : "hover:bg-slate-200/10"}`}>
              {item.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </header>
  );
}
