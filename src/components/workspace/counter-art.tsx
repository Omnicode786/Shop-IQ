/** Small line drawings of the object at the counter, not placeholder analytics. */
export function CounterArt({kind}:{kind:string}){
  const r=kind==="RESTAURANT",w=kind==="WAREHOUSE"||kind==="WHOLESALE";
  return <svg className="sq-illustration" aria-hidden="true" viewBox="0 0 112 88" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    {r ? <g><path d="M11 64h90M17 58h77c-2-21-16-34-38-34S20 37 17 58Zm33-35c-1-9 12-9 12 0M22 70h67l-6 5H28z"/><path d="M32 43c3-5 7-8 13-10M23 18l-4-5m16 3-1-7"/></g> :
     w ? <g><path d="m14 36 29-13 29 13-29 14zM14 36v28l29 15 29-15V36M43 50v29M28 30l29 13v10l-7 3v-10M58 17l17-8 22 10-22 10zM75 29v18l22-12V19M64 15l22 10"/><path d="m21 61 7 4m0-8 5 2"/></g> :
     <g transform="rotate(8 56 42)"><path d="M28 9 34 6l5 3 5-3 5 3 5-3 5 3 5-3 5 3 5-3 6 3v66l-6-3-5 3-5-3-5 3-5-3-5 3-5-3-5 3-5-3-6 3z"/><path d="M38 20h17m7 0h7M38 31h29M38 39h10m12 0h8M38 47h14m9 0h7M38 57h31"/><path d="m53 65 3 3 7-7"/></g>}
  </svg>;
}

