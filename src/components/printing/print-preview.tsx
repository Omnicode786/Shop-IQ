"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Printer } from "lucide-react";
import type { EncodedBarcode } from "@/lib/printing/barcode";
import type { Paper, PrintDocument } from "@/lib/printing/document";
import "./print.css";

function Rows({ rows }: { rows: [string, string][] }) {
  if (!rows.length) return null;
  return <dl className="iqp-meta">{rows.map(([k,v], index) => <div key={index}><dt>{k}</dt><dd dir="auto">{v}</dd></div>)}</dl>;
}
function Sheet({ doc }: { doc: PrintDocument }) {
  return <article className="iqp-sheet" aria-label={doc.title}>
    <header className="iqp-head"><div className="iqp-shop" dir="auto">{doc.shop}</div>
      {doc.address && <div className="iqp-address" dir="auto">{doc.address}</div>}
      <div className="iqp-name"><h1>{doc.title}</h1>{doc.status && <strong>{doc.status}</strong>}</div>
      <div className="iqp-number">{doc.number}</div>
      {doc.date && <div className="iqp-date">{doc.date} PKT</div>}
    </header>
    <Rows rows={doc.meta} />
    <table className="iqp-lines"><caption className="iqp-sr">Items on this document</caption><thead><tr><th scope="col">Item</th><th scope="col">Qty</th>{doc.lines.some(r => r.amount) && <th scope="col">Amount</th>}</tr></thead><tbody>
      {doc.lines.map((r,i) => <tr key={i}><td><strong dir="auto">{r.name}</strong>{r.detail && <small dir="auto">{r.detail}</small>}{r.price && <small>{r.price} each</small>}</td><td>{r.qty}</td>{r.amount && <td>{r.amount}</td>}</tr>)}
    </tbody></table>
    {doc.totals && <dl className="iqp-totals">{doc.totals.map(t => <div key={t.label} className={t.emphasis ? "iqp-total" : ""}><dt>{t.label}</dt><dd>{t.value}</dd></div>)}</dl>}
  </article>;
}
function Label({ doc, barcode, moduleSize }: { doc: PrintDocument; barcode: EncodedBarcode | null; moduleSize: number }) {
  return <article className="iqp-label" aria-label={"Product label: " + doc.title}>
    <div className="iqp-label-shop" dir="auto">{doc.shop}</div><h2 dir="auto">{doc.title}</h2>
    <div className="iqp-label-price">{doc.meta[0]?.[1]}<small> / {doc.meta[1]?.[1]}</small></div>
    {barcode && moduleSize > 0 && <><svg className="iqp-bars" viewBox={"0 0 " + barcode.modules + " 40"} preserveAspectRatio="none" role="img" aria-label={"Code 128: " + barcode.value} style={{width: (barcode.modules * moduleSize) + "mm", height:"15mm"}} shapeRendering="crispEdges"><rect x="0" y="0" width={barcode.modules} height="40" fill="#fff"/><path d={barcode.bars} fill="#000"/></svg><div className="iqp-code">{barcode.value}</div></>}
    {(!barcode || !moduleSize || doc.number !== barcode.value) && <div className="iqp-code">SKU {doc.number}</div>}
  </article>;
}
export function PrintPreview({ doc, barcode }: { doc: PrintDocument; barcode: EncodedBarcode | null }) {
  const labels = doc.kind === "label";
  const [paper, setPaper] = useState<Paper>(doc.kind === "movement" ? "A4" : "80");
  const [copies, setCopies] = useState(1);
  const host = useRef<HTMLDivElement>(null);
  const dynamicStyle = useRef<HTMLStyleElement>(null);
  const format = useRef<Paper>(paper);
  format.current = paper;
  const maxBarcodeWidth = paper === "A4" ? 181 : Number(paper) - 8;
  // Common 203 dpi thermal printers use ~0.125mm/dot. Prefer 3 whole dots/bar
  // and fall back to 2; don't squeeze long barcodes into an unscannable strip.
  const moduleSize = !barcode ? 0 : barcode.modules * .375 <= maxBarcodeWidth ? .375 : barcode.modules * .25 <= maxBarcodeWidth ? .25 : 0;
  const unavailable = labels && (!barcode || !moduleSize);
  const syncPaper = useCallback(() => {
    const style = dynamicStyle.current;
    if (!style) return;
    if (format.current === "A4") { style.textContent = "@page { size: A4; margin: 12mm; }"; return; }
    const first = host.current?.querySelector(".iqp-sheet,.iqp-label");
    const mm = first ? Math.ceil(first.getBoundingClientRect().height * 25.4 / 96) : 90;
    const long = Math.min(295, Math.max(32, mm + 9));
    style.textContent = "@page { size: " + format.current + "mm " + long + "mm; margin: 3mm; }";
  }, []);
  useEffect(() => {
    syncPaper();
    const target = host.current?.querySelector(".iqp-sheet,.iqp-label");
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncPaper) : null;
    if (target) observer?.observe(target);
    window.addEventListener("beforeprint", syncPaper);
    return () => { observer?.disconnect(); window.removeEventListener("beforeprint", syncPaper); };
  }, [paper, copies, syncPaper]);
  const print = () => { if (!unavailable) { syncPaper(); window.print(); } };
  return <main className="iqp-root" data-paper={paper} data-labels={labels || undefined}>
    <style ref={dynamicStyle}>{"@page { margin: 3mm; }"}</style>
    <section className="iqp-controls surface-card" aria-label="Print options">
      <div className="iqp-control-title"><span>SHOP-IQ</span><h1>Print preview</h1></div>
      <div className="iqp-settings">
        <label>Paper<select value={paper} onChange={e => setPaper(e.target.value as Paper)}><option value="58">58 mm roll</option><option value="80">80 mm roll</option><option value="A4">A4 sheet</option></select></label>
        {labels && <label>Labels<input type="number" min="1" max="48" step="1" value={copies} onChange={e => setCopies(Math.max(1,Math.min(48,Math.floor(Number(e.target.value) || 1))))}/></label>}
        <button type="button" disabled={unavailable} onClick={print}><Printer size={17} aria-hidden="true"/>Print</button>
      </div>
      {unavailable ? <p role="status">{barcode ? "This barcode is too wide for this paper. Choose A4 or use a shorter catalog code." : "A printable barcode is needed. Set an ASCII barcode or SKU in Products."}</p> : <p>{paper !== "A4" ? "Match the roll width in your printer settings." : "Use your printer or Save as PDF."} Print at 100% scale.</p>}
    </section>
    <div className="iqp-canvas"><div ref={host} className={"iqp-pages" + (barcode && barcode.modules * moduleSize > 75 ? " iqp-wide-code" : "")}>
      {labels ? Array.from({length:copies},(_,i) => <Label key={i} doc={doc} barcode={barcode} moduleSize={moduleSize}/>) : <Sheet doc={doc}/>}
    </div></div>
  </main>;
}
