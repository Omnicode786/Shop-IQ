import { Printer } from "lucide-react";
import { printHref, type PrintKind } from "@/lib/printing/document";

export function PrintLink({ kind, id, label = "Print", className = "" }: { kind: PrintKind; id: string; label?: string; className?: string }) {
  return <a href={printHref(kind, id)} target="_blank" rel="noopener noreferrer" title={label + " · opens print preview"}
    className={"inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted focus-visible:outline focus-visible:outline-2 " + className}>
    <Printer size={16} aria-hidden="true" />{label}<span className="sr-only"> (opens print preview)</span>
  </a>;
}
