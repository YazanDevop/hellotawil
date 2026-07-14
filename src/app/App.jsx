import { AnimatePresence } from "framer-motion";
import { useLocation } from "react-router-dom";
import AppRoutes from "./AppRoutes";
import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import ScrollToTop from "../components/layout/ScrollToTop";
import BackgroundFX from "../components/layout/BackgroundFX";

export default function App() {
  const location = useLocation();

  return (
    <div className="app-shell">
      <BackgroundFX />
      <ScrollToTop />
      <Navbar />
      <AnimatePresence mode="wait">
        <AppRoutes key={location.pathname} />
      </AnimatePresence>
      <Footer />
    </div>
  );
}
