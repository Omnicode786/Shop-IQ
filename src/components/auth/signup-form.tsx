"use client";
import {useDisplayLanguage} from "@/components/workspace/display-language";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/lib/toast";

export function SignupForm() {
  const {t:ui} = useDisplayLanguage();
  const [ready, setReady] = useState(false);
  useEffect(() => { setReady(true); }, []);
  const router = useRouter();
  const [form, setForm] = useState({ shopName: "", name: "", email: "", password: "" }); const [loading, setLoading] = useState(false); const [error, setError] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const data = await res.json().catch(()=>({}));
      if (!res.ok) throw new Error(data.error || "Signup failed");
      toast.success(ui("Workspace created successfully."));
      router.push("/admin/setup");
      router.refresh();
    } catch (err: any) {
      const errorMessage = err?.message || "Signup failed";
      setError(errorMessage);
      toast.error(ui(errorMessage));
    } finally {
      setLoading(false);
    }
  }
  return <Card className="w-full max-w-md"><CardContent className="p-6"><form method="post" onSubmit={submit} className="space-y-4"><div><h1 className="text-2xl font-semibold tracking-tight">{ui("Create your account")}</h1><p className="mt-1 text-sm text-muted-foreground">{ui("Next you will choose your business type.")}</p></div>{error ? <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{ui(error)}</div> : null}<Input disabled={!ready || loading} value={form.shopName} onChange={e=>setForm({...form, shopName:e.target.value})} aria-label={ui("Business name")} autoComplete="organization" placeholder={ui("Business name")} required/><Input disabled={!ready || loading} value={form.name} onChange={e=>setForm({...form, name:e.target.value})} aria-label={ui("Your name")} autoComplete="name" placeholder={ui("Your name")} required/><Input disabled={!ready || loading} type="email" value={form.email} onChange={e=>setForm({...form, email:e.target.value})} aria-label={ui("Email")} autoComplete="email" placeholder={ui("Email")} required/><Input disabled={!ready || loading} type="password" value={form.password} onChange={e=>setForm({...form, password:e.target.value})} aria-label={ui("Password (at least 8 characters)")} autoComplete="new-password" minLength={8} placeholder={ui("Password (at least 8 characters)")} required/><Button className="w-full" disabled={loading || !ready}>{loading ? ui("Creating...") : ui("Create workspace")}</Button><noscript>{ui("Turn on JavaScript to sign in securely.")}</noscript></form></CardContent></Card>;
}
