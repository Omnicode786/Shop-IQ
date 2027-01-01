import {Copy} from "@/components/workspace/display-language";
import type {ReactNode} from "react";
import {ChevronDown} from "lucide-react";
export function WorkSummary({children,label="View totals and details"}:{children:ReactNode;label?:string}){
  return <details className="sq-summary"><summary><ChevronDown size={16} aria-hidden="true"/><Copy text={label}/></summary>{children}</details>;
}

