"use client";
import {LanguageSwitch,useDisplayLanguage} from "@/components/workspace/display-language";
import Link from "next/link";
import type { ReactNode } from "react";
import { Layers3 } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { UiModeToggle } from "@/components/ui-mode-toggle";
export function AccountEntry({signup,children}:{signup?:boolean;children:ReactNode}){
  const {t:ui} = useDisplayLanguage();
  return <main className="flex min-h-dvh flex-col bg-background text-foreground">
    <header className="flex items-center justify-between px-4 py-3 sm:px-8">
      <Link className="inline-flex min-h-11 items-center gap-2 text-xl font-bold tracking-tight" href="/" aria-label={ui("ShopIQ home")}><Layers3 className="size-6 text-primary" />ShopIQ</Link>
      <div className="flex items-center gap-1"><LanguageSwitch/><UiModeToggle compact/><ThemeToggle/></div>
    </header>
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-5 px-4 pb-16 pt-5">
      <div>{children}</div>
      <p className="text-center text-sm text-muted-foreground">{signup ? ui("Already have an account?") : ui("New to ShopIQ?")}{" "}
        <Link className="inline-block py-2 font-medium text-primary underline underline-offset-4" href={signup?"/login":"/signup"}>{signup?ui("Sign in"):ui("Create an account")}</Link></p>
    </div>
  </main>;
}

