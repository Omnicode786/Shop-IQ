"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown, type LucideIcon } from "lucide-react";
import "./form-disclosure.css";

/** Extra fields live inside the original, origin-aware modal, not another popup. */
export function FormDisclosure({
  title, hint, icon: Icon, defaultOpen = false, revealError = false, children
}: {
  title: string; hint?: string; icon: LucideIcon; defaultOpen?: boolean;
  revealError?: boolean; children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => { if (revealError) setOpen(true); }, [revealError]);
  return <details className="sq-form-disclosure" open={open || revealError} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>
      <span className="sq-form-disclosure__icon"><Icon size={17} aria-hidden="true"/></span>
      <span className="sq-form-disclosure__copy">
        <span>{title}</span>
        {hint && <small>{hint}</small>}
      </span>
      <ChevronDown className="sq-form-chevron" size={17} aria-hidden="true"/>
    </summary>
    <div className="sq-form-disclosure__body">{children}</div>
  </details>;
}
