import JsBarcode from "jsbarcode";

export type EncodedBarcode = { value: string; bars: string; modules: number };
// CODE128 automatically selects A/B/C code sets and appends its symbol checksum.
// Work entirely in memory; product identifiers never leave the shop.
export function encodeLabel(value?: string): EncodedBarcode | null {
  if (!value) return null;
  const target: { encodings?: { data: string }[] } = {};
  try {
    JsBarcode(target, value, { format: "CODE128", displayValue: false });
    const bits = target.encodings?.map(e => e.data).join("");
    if (!bits || !/^[01]+$/.test(bits)) return null;
    // Include 10-module quiet zones on BOTH edges. Render vector paths so DPI scaling
    // doesn't blur a canvas or depend on fonts/images finishing before printing.
    let bars = "";
    for (const match of bits.matchAll(/1+/g)) {
      const x = (match.index ?? 0) + 10;
      bars += "M" + x + " 0h" + match[0].length + "v40H" + x + "z";
    }
    return { value, bars, modules: bits.length + 20 };
  } catch { return null; }
}
