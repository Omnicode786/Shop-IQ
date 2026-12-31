"use client";
import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
type Language = "en" | "ur-Latn";
const Context = createContext({ language: "en" as Language, toggle: () => {} });
export function DisplayLanguage({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>("en");
  useEffect(() => { try { if (localStorage.getItem("shopiq:workspace-labels") === "ur-Latn") setLanguage("ur-Latn"); } catch {} }, []);
  function toggle() {
    const next = language === "en" ? "ur-Latn" : "en";
    setLanguage(next);
    try { localStorage.setItem("shopiq:workspace-labels", next); } catch {}
  }
  return <Context.Provider value={{ language, toggle }}>{children}</Context.Provider>;
}
export function useDisplayLanguage() {
  const { language, toggle } = useContext(Context);
  return { language, toggle, t: (english: string, urdu: string) => language === "en" ? english : urdu };
}

