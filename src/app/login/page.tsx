import { Copy } from "@/components/workspace/display-language";
import { Suspense } from "react";
import { AccountEntry } from "@/components/auth/account-entry";
import { LoginForm } from "@/components/auth/login-form";
export default function LoginPage(){return <AccountEntry><Suspense fallback={<p><Copy text="Opening sign in…" roman="Sign in khul raha hai…"/></p>}><LoginForm/></Suspense></AccountEntry>;}

