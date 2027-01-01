import type { ReactNode } from "react";
import type { BusinessType } from "@/lib/business-types";
import { navigationFor } from "@/lib/workspace-display";
import { Copy } from "./display-language";
import { WorkspaceNav } from "./sidebar";
import { Topbar } from "./topbar";
import { WorkspaceMotion } from "./workspace-motion";
import "./workspace.css";

export function AppShell({ kind, name, role, children }: { kind: BusinessType | null; name: string; role: string; children: ReactNode }) {
  const nav = navigationFor(kind, role);
  return <div className="sq-shell">
    <WorkspaceMotion />
    <a className="sq-skip" href="#workspace-main"><Copy text="Skip to main content"/></a>
    <WorkspaceNav items={nav.items} root={nav.root} name={name} />
    <div className="sq-body">
      <Topbar role={role} name={name} root={nav.root} kind={kind} />
      <main id="workspace-main" tabIndex={-1} className="sq-main">{children}</main>
    </div>
  </div>;
}

