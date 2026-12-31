// Integer paisa throughout. Round the discount, then tax, on each sellable unit.
export function quoteUnit(price:number,discountPercent:number,taxPercent:number){
  if(![price,discountPercent,taxPercent].every(Number.isFinite)||price<0||discountPercent<0||discountPercent>100||taxPercent<0||taxPercent>100)
    throw new Error("Invalid item price or rate.");
  const base=Math.round(price*100);
  const discount=Math.round(base*Math.round(discountPercent*100)/10000);
  const tax=Math.round((base-discount)*Math.round(taxPercent*100)/10000);
  return {base,discount,tax,payable:base-discount+tax};
}
