"use client";
import {useDisplayLanguage} from "@/components/workspace/display-language";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/lib/toast";
import { loginDestination } from "@/lib/session-authority";

export function LoginForm() {
  const {t:ui} = useDisplayLanguage();
  const [ready, setReady] = useState(false);
  useEffect(() => { setReady(true); }, []);
  const params = useSearchParams();
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [loading, setLoading] = useState(false); const [error, setError] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
      const data = await res.json().catch(()=>({}));
      if (!res.ok) throw new Error(data.error || "Login failed");
      toast.success(ui("Signed in successfully."));
      // Auth cookies changed. A full navigation cannot reuse a signed-out route cache.
      window.location.assign(data.needsSetup ? "/admin/setup" : loginDestination(params.get("next"), data.redirectTo));
    } catch (err: any) {
      const errorMessage = err?.message || "Login failed";
      setError(errorMessage);
      toast.error(ui(errorMessage));
      setLoading(false);
    }
  }
  return <Card className="w-full max-w-md"><CardContent className="p-6"><form method="post" onSubmit={submit} className="flex flex-col gap-4"><div><h1 className="text-2xl font-semibold tracking-tight">{ui("Welcome back")}</h1><p className="mt-1 text-sm text-muted-foreground">{ui("Sign in to your ShopIQ workspace.")}</p></div>{error ? <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{ui(error)}</div> : null}<Input disabled={!ready || loading} type="email" value={email} onChange={e=>setEmail(e.target.value)} aria-label={ui("Email")} autoComplete="email" placeholder={ui("Email")} required/><Input disabled={!ready || loading} type="password" value={password} onChange={e=>setPassword(e.target.value)} aria-label={ui("Password")} autoComplete="current-password" placeholder={ui("Password")} required/><Button className="w-full" disabled={loading || !ready}>{loading ? ui("Signing in...") : ui("Sign in")}</Button><noscript>{ui("Turn on JavaScript to sign in securely.")}</noscript></form></CardContent></Card>;
}
