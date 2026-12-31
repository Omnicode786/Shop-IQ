import { Suspense } from "react";
import { AccountEntry } from "@/components/auth/account-entry";
import { LoginForm } from "@/components/auth/login-form";
export default function LoginPage(){return <AccountEntry><Suspense fallback={<p>Opening sign in…</p>}><LoginForm/></Suspense></AccountEntry>;}

