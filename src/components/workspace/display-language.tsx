"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Languages } from "lucide-react";
import { localeCookie, normalizeLocale, storageKey, translate, type DisplayLocale } from "@/lib/i18n/copy";

export type { DisplayLocale } from "@/lib/i18n/copy";
type LocaleValue = { language: DisplayLocale; toggle: () => void; t: (english: string, roman?: string) => string };
const Context = createContext<LocaleValue | null>(null);
function cookieValue() {
  return document.cookie.split("; ").find(pair => pair.startsWith(localeCookie+"="))?.slice(localeCookie.length+1);
}

export function DisplayLanguage({ children, initialLanguage = "en" }: { children: ReactNode; initialLanguage?: DisplayLocale }) {
  const [language, setLanguage] = useState<DisplayLocale>(initialLanguage);
  const current = useRef<DisplayLocale>(initialLanguage);
  const router = useRouter();
  const apply = useCallback((next: DisplayLocale, fromOtherTab = false) => {
    current.current = next;
    setLanguage(next);
    document.documentElement.lang = next;
    try {
      const changedCookie = cookieValue() !== next;
      if (changedCookie) {
        document.cookie = localeCookie+"="+next+"; Path=/; Max-Age=31536000; SameSite=Lax"+(location.protocol === "https:" ? "; Secure" : "");
      }
      if (changedCookie || fromOtherTab) router.refresh();
    } catch { /* In-memory language still works with cookies disabled. */ }
  }, [router]);
  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem(storageKey); } catch {}
    let cookie: string | undefined;
    try { cookie = cookieValue(); } catch {}
    const next = normalizeLocale(cookie || saved);
    if (next !== "en" || cookie || saved) apply(next);
    const sync = (e: StorageEvent) => { if (e.key === storageKey || e.key === null) { apply(normalizeLocale(e.newValue), true); } };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [apply,router]);
  const toggle = useCallback(() => {
    const next = current.current === "en" ? "ur-Latn" : "en";
    try { localStorage.setItem(storageKey, next); } catch {}
    apply(next);
  }, [apply]);
  const t = useCallback((english: string, roman?: string) => translate(language, english, roman), [language]);
  const value = useMemo(() => ({language, toggle, t}), [language, toggle, t]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
const fallback: LocaleValue = { language:"en", toggle:()=>{}, t:(english)=>english };
export function useDisplayLanguage(): LocaleValue { return useContext(Context) || fallback; }
export function Copy({text, roman}:{text:string;roman?:string}) { return useDisplayLanguage().t(text,roman); }
export function LanguageSwitch({className}:{className?:string}) {
  const { language, toggle } = useDisplayLanguage();
  // Do not present a working-looking control until its client handler is attached.
  const [ready, setReady] = useState(false);
  useEffect(() => { setReady(true); }, []);
  const description = language === "en" ? "Display language: English. Switch to Roman Urdu" : "Zaban: Roman Urdu. English karein";
  return <button type="button" disabled={!ready} className={className || "inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm focus-visible:outline"} onClick={toggle} aria-label={description} title={description}><Languages size={17} aria-hidden="true"/><span lang={language === "en" ? "ur-Latn" : "en"}>{language === "en" ? "Roman Urdu" : "English"}</span></button>;
}
