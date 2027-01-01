import { Copy } from "@/components/workspace/display-language";
import { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function DataTable({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card className="data-table-card overflow-hidden">
      <CardHeader className="border-b border-border/60 pb-4">
        <div className="flex min-w-0 items-start justify-between gap-4">
          <div className="min-w-0">
            <CardTitle className="truncate text-base tracking-normal" title={title}>{title}</CardTitle>
            {description ? <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p> : null}
          </div>
          <span className="chart-chip shrink-0"><Copy text={"Live"}/></span>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">{children}</div>
      </CardContent>
    </Card>
  );
}
