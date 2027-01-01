"use client";
import { useDiningWords } from "./words";
import { DisplayLanguage } from "@/components/workspace/display-language";
import { useEffect, useRef, useState } from "react";
import { ShoppingBag, CheckCircle } from "lucide-react";
import { Cart, describe, type Dish, type Row } from "./cart";
import { formatRs } from "@/lib/restaurant/menu";
import "./workspace.css";
export default function Page(props: { code: string; table: string }) {
  return (
    <DisplayLanguage>
      <Pickup {...props} />
    </DisplayLanguage>
  );
}
function Pickup({ code, table }: { code: string; table: string }) {
  const { word, toggle, language } = useDiningWords();
  const api = "/api/restaurant/order/" + encodeURIComponent(code);
  const [menu, setMenu] = useState<Dish[]>();
  const [shop, setShop] = useState("");
  const [cart, setCart] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<{ reference: string; state: string; totalPaisa: number }>();
  const lock = useRef(false);
  const [attempt, setAttempt] = useState<{
    requestKey: string;
    cart: Row[];
    expectedPaisa: number;
    tableLabel?: string;
  } | null>(null);
  const key = "shopiq:pickup-pending:" + code + ":" + table;
  useEffect(() => {
    let mounted = true;
    try {
      const str = sessionStorage.getItem(key);
      if (str) {
        const data = JSON.parse(str);
        if (typeof data.requestKey === "string" && Array.isArray(data.cart)) {
          setAttempt(data);
          setCart(data.cart);
        }
      }
    } catch {}
    fetch(api, { cache: "no-store" })
      .then(async (r) => {
        const b = await r.json();
        if (!r.ok) throw Error(b.error);
        if (mounted) {
          setMenu(b.menu);
          setShop(b.name);
        }
      })
      .catch((e) => {
        if (mounted) setError(e.message || "Ordering is closed.");
      });
    return () => {
      mounted = false;
    };
  }, [api, key]);
  async function send() {
    if (lock.current || !cart.length) return;
    lock.current = true;
    setBusy(true);
    setError("");
    const data = attempt ?? {
      requestKey: crypto.randomUUID(),
      cart,
      expectedPaisa: cart.reduce((n, row) => n + row.quantity * describe(menu ?? [], row).price, 0),
      ...(table ? { tableLabel: table } : {})
    };
    setAttempt(data);
    try {
      sessionStorage.setItem(key, JSON.stringify(data));
    } catch {}
    try {
      const r = await fetch(api, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(data)
      });
      const b = await r.json();
      if (!r.ok) {
        if (r.status >= 400 && r.status < 500) {
          setAttempt(null);
          try {
            sessionStorage.removeItem(key);
          } catch {}
        }
        throw Error(b.error || "Please try again.");
      }
      setSaved(b);
      setCart([]);
      setAttempt(null);
      try {
        sessionStorage.removeItem(key);
      } catch {}
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please retry the same request.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <main className="rk">
      <header className="rk-head">
        <span className="rk-mark">
          <ShoppingBag />
        </span>
        <div>
          <small>{table ? "TABLE " + table : "DIRECT PICKUP"}</small>
          <h1>{shop || "Pickup menu"}</h1>
        </div>
        <button type="button" onClick={toggle} aria-label="Change display language">
          {language === "en" ? "Roman Urdu" : "English"}
        </button>
      </header>
      {error && (
        <p className="rk-alert" role="alert">
          {error}
        </p>
      )}
      {saved ? (
        <div className="rk-panel surface-card">
          <CheckCircle />
          <h2>Request #{saved.reference}</h2>
          <p>
            {saved.state === "DECLINED"
              ? "This request was declined."
              : saved.state === "REQUESTED"
                ? table
                  ? "Ask staff to confirm your table request."
                  : "Ask the counter to confirm your pickup."
                : "Your request has been processed."}
          </p>
          <p>{formatRs(saved.totalPaisa)} · Pay the restaurant in person</p>
        </div>
      ) : menu ? (
        <div className="rk-panel surface-card">
          <p className="rk-note">
            {table
              ? "Ordering for table " + table + ". Staff will confirm your table before preparation."
              : "Choose your dishes. The restaurant confirms pickup at the counter."}{" "}
            No payment is taken here.
          </p>
          <fieldset disabled={busy || !!attempt}>
            <Cart rows={cart} onChange={setCart} menu={menu} />
          </fieldset>
          {attempt && !busy && (
            <p className="rk-note">
              An order might already have arrived. Retry the same request to avoid ordering twice.
            </p>
          )}
          <button className="rk-main" disabled={busy || !cart.length} onClick={send}>
            {busy
              ? "Sending…"
              : attempt
                ? word("Check my request")
                : table
                  ? word("Request table order")
                  : word("Request pickup")}
          </button>
        </div>
      ) : !error ? (
        <p>Loading menu…</p>
      ) : null}
    </main>
  );
}
