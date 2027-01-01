"use client";
import {useDisplayLanguage} from "@/components/workspace/display-language";
import { useDiningWords } from "./words";
import { useEffect, useState, type ReactNode } from "react";
import { Plus, Minus, Utensils, ShoppingBag, Search } from "lucide-react";
import { createPortal } from "react-dom";
import { formatRs, type Modifier, type Recipe } from "@/lib/restaurant/menu";
export type Dish = {
  id: string;
  name: string;
  pricePaisa: number;
  modifiers: Modifier[];
  recipe?: Recipe;
  active?: boolean;
};
export type Row = { dishId: string; quantity: number; modifier?: string };
export function describe(menu: Dish[], row: Row) {
  const dish = menu.find((x) => x.id === row.dishId);
  return {
    name: dish?.name ?? "Unavailable",
    price: (dish?.pricePaisa ?? 0) + (dish?.modifiers.find((x) => x.name === row.modifier)?.extraPaisa ?? 0)
  };
}
export function Cart({ menu, rows, onChange, actions, children, stickyCheckout=false }: { menu: Dish[]; rows: Row[]; onChange: (r: Row[]) => void; actions?: ReactNode; children?: ReactNode; stickyCheckout?:boolean }) {
  const {t:ui} = useDisplayLanguage();
  const { word } = useDiningWords();
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [mobileBottom,setMobileBottom]=useState<number|null>(null);
  useEffect(()=>{
    if(!stickyCheckout)return;
    const mq=window.matchMedia("(max-width:900px)");
    const nav=document.querySelector<HTMLElement>(".sq-tabs");
    const measure=()=>{
      if(!mq.matches){setMobileBottom(null);return;}
      setMobileBottom(nav?.getBoundingClientRect().height??0);
    };
    const observer=new ResizeObserver(measure);
    if(nav)observer.observe(nav);
    mq.addEventListener("change",measure);
    measure();
    return()=>{observer.disconnect();mq.removeEventListener("change",measure);};
  },[stickyCheckout]);
  const mobile=mobileBottom!==null&&rows.length>0&&Boolean(actions);
  const amount=formatRs(rows.reduce((s,r)=>s+describe(menu,r).price*r.quantity,0));

  function alter(dishId: string, modifier: string | undefined, qty: number) {
    const i = rows.findIndex((x) => x.dishId === dishId && x.modifier === modifier);
    if (i < 0) {
      if (rows.length >= 20) return;
      onChange([...rows, { dishId, quantity: 1, ...(modifier ? { modifier } : {}) }]);
      return;
    }
    const next = rows
      .map((x, j) => (j !== i ? x : { ...x, quantity: Math.min(25, x.quantity + qty) }))
      .filter((x) => x.quantity > 0);
    onChange(next);
  }
  return (
    <div className="rk-cart">
      <section className="rk-catalog">
        <label className="rk-label rk-search">
          {word("Find a dish")}
          <Search size={18} aria-hidden="true"/>
          <input
            aria-label={ui("Find a dish")}
            placeholder="Biryani, chai…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="rk-dishes">
          {menu
            .filter((d) => d.active !== false && d.name.toLowerCase().includes(query.trim().toLowerCase()))
            .map((d) => (
              <article className="rk-dish" key={d.id}>
                <span className="rk-dish-mark"><Utensils size={17} aria-hidden="true"/></span>
                <strong>{d.name}</strong>
                {d.modifiers.length > 0 && (
                  <select
                    aria-label={d.name + ui(" option")}
                    value={choices[d.id] ?? ""}
                    onChange={(e) => setChoices({ ...choices, [d.id]: e.target.value })}
                  >
                    <option value="">{ui("Regular")}</option>
                    {d.modifiers.map((m) => (
                      <option key={m.name} value={m.name}>
                        {m.name} +{formatRs(m.extraPaisa)}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => alter(d.id, choices[d.id] || undefined, 1)}
                  aria-label={ui("Add ") + d.name}
                >
                  <Plus size={16} />
                  <span className="rk-price">{formatRs(d.pricePaisa + (d.modifiers.find((m) => m.name === choices[d.id])?.extraPaisa ?? 0))}</span>
                </button>
              </article>
            ))}
        </div>
        {!menu.some((d) => d.active !== false && d.name.toLowerCase().includes(query.trim().toLowerCase())) && (
          <p className="rk-note">{ui("No dishes to show.")}</p>
        )}
      </section>
      <section className="rk-basket">
        <header><h3><ShoppingBag size={19} aria-hidden="true"/> {word("Your order")}</h3><span className="rk-count" aria-label={ui("Items","Items")}>{rows.reduce((sum, r) => sum + r.quantity, 0)}</span></header>
        {!rows.length && <p className="rk-empty-basket">{word("Tap a dish to add it here.")}</p>}
        {rows.map((r) => {
          const item = describe(menu, r);
          return (
            <div className="rk-basket-line" key={r.dishId + ":" + (r.modifier ?? "")}>
              <span className="rk-basket-name">
                <strong>{item.name}</strong>
                <small>{formatRs(item.price * r.quantity)}</small>
                {r.modifier && <small>{r.modifier}</small>}
              </span>
              <div className="rk-step">
                <button
                  type="button"
                  aria-label={ui("Remove one ") + item.name}
                  onClick={() => alter(r.dishId, r.modifier, -1)}
                >
                  <Minus size={13} />
                </button>
                {r.quantity}
                <button
                  type="button"
                  aria-label={ui("Add one ") + item.name}
                  onClick={() => alter(r.dishId, r.modifier, 1)}
                >
                  <Plus size={13} />
                </button>
              </div>
            </div>
          );
        })}
        {children}
        {mobile ? createPortal(<div className="rk-mobile-checkout rk-editor-surface" style={{bottom:mobileBottom!}} aria-label={ui("Order total","Order ka total")}>
          <div className="rk-mobile-total" aria-live="polite"><span>{ui("Total")}</span><b>{amount}</b></div>
          <div className="rk-order-actions">{actions}</div>
        </div>,document.body) : <>
          <div className="rk-total">{ui("Total")} <b aria-live="polite">{amount}</b></div>
          {actions&&<div className="rk-order-actions">{actions}</div>}
        </>}
      </section>
    </div>
  );
}
