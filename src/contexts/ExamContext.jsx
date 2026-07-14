import { createContext, useContext, useMemo, useState } from "react";

const ExamContext = createContext(null);

export function ExamProvider({ children }) {
  const [session, setSession] = useState(null);

  const value = useMemo(() => ({ session, setSession }), [session]);
  return <ExamContext.Provider value={value}>{children}</ExamContext.Provider>;
}

export function useExamContext() {
  const ctx = useContext(ExamContext);
  if (!ctx) throw new Error("useExamContext must be used inside ExamProvider");
  return ctx;
}
