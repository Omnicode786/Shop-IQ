import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { loadPrintDocument } from "@/lib/printing/load-document";
import { isPrintKind } from "@/lib/printing/document";
import { encodeLabel } from "@/lib/printing/barcode";
import { PrintPreview } from "@/components/printing/print-preview";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const metadata: Metadata = { title: "Print preview · Shop-IQ", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function PrintPage({ params: pendingParams }: { params: Promise<{ kind: string; id: string }> }) {
  const params = await pendingParams;
  if (!isPrintKind(params.kind)) notFound();
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const document = await loadPrintDocument(user, params.kind, params.id);
  if (!document) notFound();
  return <PrintPreview doc={document} barcode={document.kind === "label" ? encodeLabel(document.barcode) : null} />;
}
