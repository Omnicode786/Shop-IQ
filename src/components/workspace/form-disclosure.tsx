"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown, type LucideIcon } from "lucide-react";

/** Native disclosure: no additional dialog, focus trap or tab stops inside when closed. */
export function FormDisclosure({
  title, hint, icon: Icon, defaultOpen = false, revealError = false, children
}: {
  title: string; hint?: string; icon: LucideIcon; defaultOpen?: boolean;
  revealError?: boolean; children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => { if (revealError) setOpen(true); }, [revealError]);
  return <details className="rounded-xl border border-border bg-card text-card-foreground"
    open={open || revealError} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="group flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
      <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
      <span className="min-w-0 flex-1 break-words">{title}</span>
      {hint && <small className="max-w-[44%] truncate text-xs font-normal text-muted-foreground" title={hint}>{hint}</small>}
      <ChevronDown className={"size-4 shrink-0 text-muted-foreground motion-safe:transition-transform " + (open ? "rotate-180" : "")} aria-hidden="true" />
    </summary>
    <div className="grid gap-3 border-t border-border px-3 pb-3 pt-3 sm:grid-cols-2">{children}</div>
  </details>;
}
