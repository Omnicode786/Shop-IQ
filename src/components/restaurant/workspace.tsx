"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import QRCode from "qrcode";
import { ChefHat, CircleCheck, CircleX, ReceiptText, ClipboardList, BookOpen, Utensils, Clock, Plus, ArrowRight, Share2 } from "lucide-react";
import { Reservations, type Booking } from "./reservations";
import { Cart, type Row, type Dish } from "./cart";
import { formatRs, type State, type Recipe, type Modifier } from "@/lib/restaurant/menu";
import { PrintLink } from "@/components/printing/print-link";
import { closeDetails, openFrom } from "@/components/workspace/origin-motion";
import { useOriginConfirm } from "@/components/workspace/origin-confirm";
import { useDisplayLanguage } from "@/components/workspace/display-language";
import { useDiningWords } from "./words";
import "./workspace.css";
type Ticket = {
  id: string;
  kind: string;
  tableLabel: string | null;
  createdAt: string;
  totalPaisa: number;
  state: State;
  lines: { name: string; quantity: number; modifier: string | null }[];
};
type Model = {
  bookings: Booking[];
  manager: boolean;
  menu: Dish[];
  tickets: Ticket[];
  recent: Ticket[];
  ingredients: { id: string; name: string; unit: string }[];
  customers: { id: string; name: string }[];
  profile: { directOpen: boolean; publicCode: string } | null;
};
const title: Record<State, string> = {
  REQUESTED: "Online request",
  QUEUED: "Waiting",
  COOKING: "Cooking",
  READY: "Ready",
  CLOSED: "Paid",
  DECLINED: "Declined"
};
const next: Partial<Record<State, [State, string]>> = {
  REQUESTED: ["QUEUED", "Accept order"],
  QUEUED: ["COOKING", "Start cooking"],
  COOKING: ["READY", "Mark ready"],
  READY: ["CLOSED", "Cash received"]
};
function Share({ code }: { code: string }) {
  const {t:ui} = useDisplayLanguage();
  const [url, setUrl] = useState("");
  const [qr, setQr] = useState("");
  const [table, setTable] = useState("");
  useEffect(() => {
    let alive = true;
    const address =
      location.origin + "/order/" + code + (table.trim() ? "?table=" + encodeURIComponent(table.trim()) : "");
    setUrl(address);
    QRCode.toDataURL(address, { width: 160, margin: 2 })
      .then((data) => {
        if (alive) setQr(data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [code, table]);
  return (
    <div className="rk-share">
      {qr && <Image unoptimized src={qr} width={120} height={120} alt={ui("QR code for this restaurant menu")} />}
      <div>
        <label>
          {ui("Table QR (blank for pickup)")}<input
            aria-label={ui("Table for QR code")}
            maxLength={24}
            value={table}
            placeholder={ui("e.g. 4")}
            onChange={(e) => setTable(e.target.value)}
          />
        </label>
        <strong>{table.trim() ? ui("Scan at table ") + table.trim() : ui("Scan to order pickup")}</strong>
        <a href={url} target="_blank" rel="noreferrer">
          {ui("Open customer menu ↗")}</a>
        <input aria-label={ui("Share this menu link")} readOnly value={url} onFocus={(e) => e.target.select()} />
      </div>
    </div>
  );
}
export default function Restaurant({ role }: { role: "admin" | "staff" }) {
  const {t:ui} = useDisplayLanguage();
  const { word } = useDiningWords();
  const { t: local } = useDisplayLanguage();
  const { ask, confirmation } = useOriginConfirm();
  const params = useSearchParams();
  const tab = params.get("view") ?? "orders";
  const section = ["orders", "kitchen", "menu"].includes(tab) ? tab : "orders";
  const [data, setData] = useState<Model>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const epoch = useRef(0);
  const [cart, setCart] = useState<Row[]>([]);
  const [kind, setKind] = useState("TAKEAWAY");
  const [table, setTable] = useState("");
  const [customer, setCustomer] = useState("");
  const attempt = useRef<{ signature: string; key: string } | null>(null);
  const uncertain = useRef(false);
  const [edit, setEdit] = useState("");
  const dishEditor = useRef<HTMLDetailsElement>(null);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [recipe, setRecipe] = useState<Recipe>([]);
  const [ingredient, setIngredient] = useState("");
  const [units, setUnits] = useState("1");
  const [mods, setMods] = useState<Modifier[]>([]);
  const [opt, setOpt] = useState("");
  const [cost, setCost] = useState("");
  const load = useCallback(async () => {
    const counter = ++epoch.current;
    const res = await fetch("/api/restaurant", { cache: "no-store" });
    const body = await res.json();
    if (!res.ok) throw Error(body.error ?? "Could not open restaurant.");
    if (epoch.current === counter) setData(body);
  }, []);
  const cancelPending=useCallback(()=>{ epoch.current++; },[]);
  useEffect(() => {
    load().catch((e) => setError(e.message));
    const poll = setInterval(() => {
      if (!document.hidden && !lock.current) load().catch(() => {});
    }, 10000);
    return () => {
      cancelPending();
      clearInterval(poll);
    };
  }, [load, cancelPending]);
  async function send(cmd: unknown, ok: string, onSaved?: () => void) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const res = await fetch("/api/restaurant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(cmd)
      });
      const b = await res.json();
      if (!res.ok) throw Error(b.error ?? "Not saved.");
      onSaved?.();
      setNotice(ok);
      try {
        await load();
      } catch {
        setError("Saved. Refresh to see the updated board.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Connection interrupted. Please retry.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function addTicket() {
    if (!cart.length || (!table.trim() && kind === "DINE_IN")) return;
    const payload = {
      action: "order",
      kind,
      ...(kind === "DINE_IN" ? { tableLabel: table.trim() } : {}),
      ...(customer ? { customerId: customer } : {}),
      cart
    };
    const sig = JSON.stringify(payload);
    if (uncertain.current && attempt.current?.signature !== sig) {
      setError("Check the kitchen board before changing an unconfirmed order.");
      return;
    }
    if (attempt.current?.signature !== sig) attempt.current = { signature: sig, key: crypto.randomUUID() };
    uncertain.current = true;
    void send({ ...payload, requestKey: attempt.current.key }, "Sent to the kitchen.", () => {
      setCart([]);
      setTable("");
      setCustomer("");
      attempt.current = null;
      uncertain.current = false;
    });
  }
  function menuForm() {
    const amount = Math.round(Number(price) * 100);
    if (!name.trim() || !Number.isInteger(amount) || amount < 1) {
      setError("Add a dish name and price.");
      return;
    }
    void send(
      { action: "dish", ...(edit ? { id: edit } : {}), name: name.trim(), pricePaisa: amount, recipe, modifiers: mods },
      edit ? "Dish updated." : "Dish added.",
      () => {
        if (dishEditor.current) closeDetails(dishEditor.current, true);
        setEdit("");
        setName("");
        setPrice("");
        setRecipe([]);
        setMods([]);
      }
    );
  }
  function card(t: Ticket) {
    const advance = next[t.state];
    const StateIcon = ({ REQUESTED: ClipboardList, QUEUED: Clock, COOKING: ChefHat, READY: CircleCheck, CLOSED: ReceiptText, DECLINED: CircleX } as const)[t.state];
    return (
      <article className="rk-ticket surface-card" data-state={t.state} key={t.id}>
        <header>
          <div>
            <strong>
              {t.tableLabel ? ui("Table ") + t.tableLabel : t.kind === "DIRECT" ? ui("Online pickup") : ui("Takeaway")}
            </strong>
            <small>
              #{t.id.slice(-7).toUpperCase()} ·{" "}
              {new Date(t.createdAt).toLocaleTimeString("en-PK", { hour: "numeric", minute: "2-digit" })}
            </small>
          </div>
          <span className="rk-pill" data-state={t.state}>
            <StateIcon aria-hidden="true" size={13} />{word(title[t.state])}
          </span>
        </header>
        <ul>
          {t.lines.map((l, i) => (
            <li key={i}>
              <b>{l.quantity} ×</b> {l.name}
              {l.modifier && " · " + l.modifier}
            </li>
          ))}
        </ul>
        <b>{formatRs(t.totalPaisa)}</b>
        <footer>
          {advance && (
            <button
              className="rk-main"
              disabled={busy}
              onClick={e => {
                const commit = () => { void send({ action:"move", id:t.id, state:advance[0] }, title[advance[0]]); };
                if (t.state === "REQUESTED" && t.tableLabel) {
                  ask(e.currentTarget, word("Accept order"),
                    local("Verify this request came from table ", "Tasdeeq karein ke darkhwast is mez se aayi hai: ") + t.tableLabel,
                    word("Accept order"), commit);
                } else if (advance[0] === "CLOSED") {
                  ask(e.currentTarget, word("Cash received"),
                    local("Confirm you received ", "Tasdeeq karein ke aap ko ") + formatRs(t.totalPaisa) +
                      local(" in cash. This records the sale and a cash payment.", " naqad mil gaye. Is se sale aur adaigi darj hogi."),
                    local("Record cash payment", "Naqad adaigi darj karein"), commit);
                } else commit();
              }}
            >
              {word(advance[1])} <ArrowRight size={15} />
            </button>
          )}
          {["REQUESTED", "QUEUED"].includes(t.state) && (
            <button
              disabled={busy}
              onClick={e => ask(e.currentTarget, local("Decline ticket?", "Order mana karein?"),
                local("No stock or payment will be recorded.", "Koi stock ya adaigi darj nahi hogi."), word("Decline"),
                () => { void send({ action:"move", id:t.id, state:"DECLINED" }, "Ticket declined."); })}
            >
              {word("Decline")}
            </button>
          )}
          {!["REQUESTED", "DECLINED", "CLOSED"].includes(t.state) && (
            <PrintLink kind="kitchen" id={t.id} label={word("Kitchen slip")} />
          )}
          {t.state === "CLOSED" && <PrintLink kind="restaurant-receipt" id={t.id} label={word("Print receipt")} />}
        </footer>
      </article>
    );
  }
  return (
    <section className="rk" aria-label={ui("Restaurant counter workspace")}>
      {confirmation}
      <header className="rk-head">
        <span className="rk-mark">
          <Utensils />
        </span>
        <div>
          <small>{ui("SHOP-IQ / RESTAURANT")}</small>
          <h1>{word("Restaurant counter")}</h1>
        </div>
      </header>
      <nav className="rk-tabs" aria-label={ui("Restaurant workspace")}>
        {(
          [
            ["orders", "New order", ClipboardList],
            ["kitchen", "Kitchen", ChefHat],
            ["menu", "Menu", BookOpen]
          ] as const
        ).map(([id, label, Icon]) => (
          <Link
            key={id}
            aria-current={section === id ? "page" : undefined}
            href={"/" + role + "/restaurant?view=" + id}
          >
            <Icon size={18} />
            {word(label)}
          </Link>
        ))}
      </nav>
      {error && (
        <div className="rk-alert" role="alert">
          {ui(error)}
        </div>
      )}
      {notice && (
        <p role="status" className="rk-ok">
          {ui(notice)}
        </p>
      )}
      {!data && !error && <p>{ui("Opening counter…")}</p>}
      {data && section === "orders" && (
        <section className="rk-panel surface-card">
          <header>
            <h2>{word("New order")}</h2>
            <small>{word("Choose dishes, then send to kitchen.")}</small>
          </header>
          <div className="rk-fields">
            <label>
              {word("Order type")}
              <select value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="TAKEAWAY">{word("Takeaway")}</option>
                <option value="DINE_IN">{word("Dine in")}</option>
              </select>
            </label>
            {kind === "DINE_IN" && (
              <label>
                {ui("Table")}<input maxLength={24} placeholder={ui("e.g. 4")} value={table} onChange={(e) => setTable(e.target.value)} />
              </label>
            )}
          </div>
          <Cart rows={cart} onChange={setCart} menu={data.menu} />
          <details>
            <summary>{word("Customer & loyalty")}</summary>
            <label>
              {ui("Customer")}<select value={customer} onChange={(e) => setCustomer(e.target.value)}>
                <option value="">{ui("Walk in")}</option>
                {data.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <small>{ui("Link a customer to their receipt. Opted-in customers can earn visit stamps.")}</small>
          </details>
          <Reservations bookings={data.bookings} busy={busy} send={send} />
          <button
            className="rk-main"
            disabled={busy || !cart.length || (kind === "DINE_IN" && !table.trim())}
            onClick={addTicket}
          >
            <ChefHat size={18} />
            {word("Send to kitchen")}
          </button>
          {uncertain.current && !busy && error && (
            <button
              onClick={e => ask(e.currentTarget, local("Send again?", "Dobara bhejein?"),
                local("Only reset this attempt if the kitchen did not receive the order.", "Sirf tab dobara koshish karein jab kitchen ko order na mila ho."),
                local("Kitchen has no order", "Kitchen ko order nahi mila"), () => {
                  attempt.current = null;
                  uncertain.current = false;
                  setError("");
                })}
            >
              {ui("I checked the kitchen board")}</button>
          )}
        </section>
      )}
      {data && section === "kitchen" && (
        <section className="rk-panel surface-card">
          <header>
            <h2>{word("Kitchen board")}</h2>
            <small>
              <Clock size={14} /> {ui("Refreshes every 10 seconds")}</small>
          </header>
          {data.tickets.length ? (
            <div className="rk-grid">{data.tickets.map(card)}</div>
          ) : (
            <div className="rk-empty">
              <ChefHat />
              <h3>{word("No open tickets")}</h3>
              <Link href={"/" + role + "/restaurant?view=orders"}>{word("Take an order")}</Link>
            </div>
          )}
          <details>
            <summary>{ui("Recently settled (")}{data.recent.length})</summary>
            <div className="rk-grid">{data.recent.map(card)}</div>
          </details>
        </section>
      )}
      {data && section === "menu" && (
        <section className="rk-panel surface-card">
          <header>
            <h2>{ui("Menu")}</h2>
            <small>{data.menu.filter((d) => d.active).length} {ui("dishes available")}</small>
          </header>
          {data.manager && (
            <details ref={dishEditor}>
              <summary>
                <Plus size={15} /> {word(edit ? "Edit dish" : "Add a dish")}
              </summary>
              <div className="rk-fields">
                <label>
                  {ui("Dish name")}<input
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Chicken biryani"
                  />
                </label>
                <label>
                  {ui("Price · Rs")}<input
                    type="number"
                    min=".01"
                    max="100000"
                    step=".01"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                  />
                </label>
              </div>
              <details>
                <summary>{word("Ingredients per serving")}</summary>
                <small>{ui("Use your stock unit, e.g. grams for rice. Stock reduces when cooking starts.")}</small>
                <div className="rk-fields">
                  <select aria-label={ui("Ingredient")} value={ingredient} onChange={(e) => setIngredient(e.target.value)}>
                    <option value="">{ui("Choose ingredient")}</option>
                    {data.ingredients
                      .filter((i) => !recipe.some((r) => r.productId === i.id))
                      .map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name} ({i.unit})
                        </option>
                      ))}
                  </select>
                  <input
                    aria-label={ui("Units per serving")}
                    type="number"
                    min="1"
                    max="100000"
                    value={units}
                    onChange={(e) => setUnits(e.target.value)}
                  />
                  <button
                    disabled={
                      !ingredient || !Number.isInteger(+units) || +units < 1 || +units > 100000 || recipe.length >= 25
                    }
                    onClick={() => {
                      setRecipe([...recipe, { productId: ingredient, units: +units }]);
                      setIngredient("");
                      setUnits("1");
                    }}
                  >
                    {ui("Add ingredient")}</button>
                </div>
                {recipe.map((r) => (
                  <button key={r.productId} onClick={() => setRecipe(recipe.filter((x) => x !== r))}>
                    {data.ingredients.find((i) => i.id === r.productId)?.name} × {r.units} {ui("· remove")}</button>
                ))}
              </details>
              <details>
                <summary>{word("Optional add-ons")}</summary>
                <div className="rk-fields">
                  <input
                    aria-label={ui("Option name")}
                    placeholder={ui("Extra chutney")}
                    value={opt}
                    maxLength={30}
                    onChange={(e) => setOpt(e.target.value)}
                  />
                  <input
                    aria-label={ui("Additional price in rupees")}
                    type="number"
                    min="0"
                    step=".01"
                    value={cost}
                    onChange={(e) => setCost(e.target.value)}
                  />
                  <button
                    disabled={
                      !opt.trim() ||
                      !cost ||
                      +cost < 0 ||
                      +cost > 10000 ||
                      mods.length >= 6 ||
                      mods.some((m) => m.name.toLowerCase() === opt.trim().toLowerCase())
                    }
                    onClick={() => {
                      setMods([...mods, { name: opt.trim(), extraPaisa: Math.round(+cost * 100) }]);
                      setOpt("");
                      setCost("");
                    }}
                  >
                    {ui("Add option")}</button>
                </div>
                {mods.map((m) => (
                  <button key={m.name} onClick={() => setMods(mods.filter((x) => x !== m))}>
                    {m.name} {ui("· remove")}</button>
                ))}
              </details>
              <button className="rk-main" disabled={busy || !name.trim() || !(+price > 0)} onClick={menuForm}>
                {ui("Save dish")}</button>
              {edit && (
                <button
                  onClick={() => {
                    if (dishEditor.current) closeDetails(dishEditor.current, true);
                    setEdit("");
                    setName("");
                    setPrice("");
                    setRecipe([]);
                    setMods([]);
                  }}
                >
                  {ui("Cancel edit")}</button>
              )}
            </details>
          )}
          <div>
            {data.menu.map((d) => (
              <div key={d.id} className="rk-row">
                <strong>{d.name}</strong>
                <span>{formatRs(d.pricePaisa)}</span>
                {data.manager && (
                  <button
                    disabled={busy}
                    onClick={e => {
                      setEdit(d.id);
                      setName(d.name);
                      setPrice(String(d.pricePaisa / 100));
                      setRecipe(d.recipe ?? []);
                      setMods(d.modifiers);
                      if (dishEditor.current) {
                        openFrom(dishEditor.current, e.currentTarget);
                        dishEditor.current.querySelector("input")?.focus({ preventScroll: true });
                        dishEditor.current.scrollIntoView({ block: "nearest", behavior: "instant" });
                      }
                    }}
                  >
                    {ui("Edit")}</button>
                )}
                {data.manager && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      send(
                        { action: "availability", id: d.id, active: !d.active },
                        d.active ? "Dish paused." : "Dish available."
                      )
                    }
                  >
                    {d.active ? ui("Pause") : ui("Make available")}
                  </button>
                )}
              </div>
            ))}
          </div>
          {data.manager && (
            <details>
              <summary>
                <Share2 size={16} /> {ui("Table & pickup QR")}</summary>
              <p className="rk-note">
                {ui("Customers request pickup or order from a table. Your team verifies each request. Payment is collected at the counter.")}</p>
              {data.profile?.directOpen && <Share code={data.profile.publicCode} />}
              <button
                disabled={busy}
                onClick={() =>
                  send(
                    { action: "direct", open: !data.profile?.directOpen },
                    data.profile?.directOpen ? "Pickup link closed." : "Pickup link opened."
                  )
                }
              >
                {data.profile?.directOpen ? ui("Close pickup link") : ui("Open pickup link")}
              </button>
            </details>
          )}
        </section>
      )}
    </section>
  );
}
