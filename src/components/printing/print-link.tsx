"use client";
import {useDisplayLanguage} from "@/components/workspace/display-language";
import { Printer } from "lucide-react";
import { printHref, type PrintKind } from "@/lib/printing/document";

export function PrintLink({ kind, id, label = "Print", className = "" }: { kind: PrintKind; id: string; label?: string; className?: string }) {
  const {t:ui} = useDisplayLanguage();
  return <a href={printHref(kind, id)} target="_blank" rel="noopener noreferrer" title={ui(label) + ui(" · opens print preview")}
    className={"inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--sq-control-radius)] border border-border glass-chip px-3 text-sm font-medium text-center hover:bg-muted focus-visible:outline focus-visible:outline-2 " + className}>
    <Printer size={16} aria-hidden="true" />{ui(label)}<span className="sr-only"> {ui("(opens print preview)")}</span>
  </a>;
}
