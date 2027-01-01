"use client";
import {useDisplayLanguage} from "@/components/workspace/display-language";
import { useDiningWords } from "./words";
import { useState } from "react";
import { Plus, Minus, Utensils, ShoppingBag } from "lucide-react";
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
export function Cart({ menu, rows, onChange }: { menu: Dish[]; rows: Row[]; onChange: (r: Row[]) => void }) {
  const {t:ui} = useDisplayLanguage();
  const { word } = useDiningWords();
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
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
      <section>
        <label className="rk-label">
          {word("Find a dish")}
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
                <Utensils size={18} aria-hidden />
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
                  {formatRs(d.pricePaisa + (d.modifiers.find((m) => m.name === choices[d.id])?.extraPaisa ?? 0))}
                </button>
              </article>
            ))}
        </div>
        {!menu.some((d) => d.active !== false && d.name.toLowerCase().includes(query.trim().toLowerCase())) && (
          <p className="rk-note">{ui("No dishes to show.")}</p>
        )}
      </section>
      <section className="rk-basket">
        <h3>
          <ShoppingBag size={19} /> {word("Your order")}
        </h3>
        {!rows.length && <p className="rk-note">{word("Tap a dish to add it here.")}</p>}
        {rows.map((r) => {
          const item = describe(menu, r);
          return (
            <div className="rk-row" key={r.dishId + ":" + (r.modifier ?? "")}>
              <span>
                {item.name}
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
        <div className="rk-total">
          {ui("Total")} <b>{formatRs(rows.reduce((s, r) => s + describe(menu, r).price * r.quantity, 0))}</b>
        </div>
      </section>
    </div>
  );
}
