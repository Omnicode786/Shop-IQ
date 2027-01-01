"use client";
import { OriginEditor } from "@/components/workspace/origin-editor";
import { useOriginConfirm } from "@/components/workspace/origin-confirm";
import { useDisplayLanguage } from "@/components/workspace/display-language";
import { useDiningWords } from "./words";
import { useState, useRef } from "react";
import { CalendarDays, Plus } from "lucide-react";
export type Booking = {
  id: string;
  guest: string;
  tableKey: string;
  party: number;
  startsAt: string;
  endsAt: string;
  state: string;
};
type Props = {
  bookings: Booking[];
  busy: boolean;
  error?: string;
  send: (cmd: unknown, msg: string, onSaved?: () => void) => Promise<void>;
};
export function Reservations({ bookings, busy, error, send }: Props) {
  const {t:ui} = useDisplayLanguage();
  const { word } = useDiningWords();
  const { t } = useDisplayLanguage();
  const { ask, confirmation } = useOriginConfirm();
  const [source,setSource]=useState<HTMLElement|null>(null),[saved,setSaved]=useState(false);
  const [guest, G] = useState("");
  const [table, T] = useState("");
  const [party, P] = useState("2");
  const [at, A] = useState("");
  const [min, M] = useState("60");
  const ref = useRef<{ sig: string; key: string }>();
  function submit() {
    if (!at || !guest.trim() || !table.trim()) return;
    const startsAt = new Date(at + ":00+05:00");
    if (!Number.isFinite(+startsAt)) return;
    const data = {
      action: "book",
      guest: guest.trim(),
      table: table.trim(),
      party: +party,
      startsAt: startsAt.toISOString(),
      minutes: +min
    };
    const sig = JSON.stringify(data);
    if (ref.current?.sig !== sig) ref.current = { sig, key: crypto.randomUUID() };
    void send({ ...data, requestKey: ref.current.key }, "Table booked.", () => {
      ref.current = undefined;
      setSaved(true);
    });
  }
  return (
    <><header><h2 className="rk-booking-heading"><CalendarDays size={19} aria-hidden="true"/> {word("Table bookings")}</h2><button type="button" className="rk-main" onClick={e=>{setSaved(false);setSource(e.currentTarget)}}><Plus size={17} aria-hidden="true"/>{word("Book table")}</button></header>
      {source&&<OriginEditor source={source} title={word("Book table")} busy={busy} saved={saved} error={error?ui(error):undefined} className="rk-editor-surface rk-reservations" onDismiss={()=>{if(saved){G("");T("");A("");}setSource(null);setSaved(false);}}><div className="rk-fields">
        <label>
          {ui("Guest name")}<input value={guest} maxLength={80} onChange={(e) => G(e.target.value)} />
        </label>
        <label>
          {ui("Table")}<input value={table} maxLength={24} placeholder={ui("e.g. 4")} onChange={(e) => T(e.target.value)} />
        </label>
        <label>
          {ui("Guests")}<input type="number" min={1} max={100} value={party} onChange={(e) => P(e.target.value)} />
        </label>
        <label>
          {ui("When · Pakistan time")}<input type="datetime-local" value={at} onChange={(e) => A(e.target.value)} />
        </label>
        <label>
          {ui("Duration")}<select value={min} onChange={(e) => M(e.target.value)}>
            <option value="30">{ui("30 min")}</option>
            <option value="60">{ui("1 hour")}</option>
            <option value="90">{ui("90 min")}</option>
            <option value="120">{ui("2 hours")}</option>
          </select>
        </label>
        <button className="rk-main"
          disabled={
            busy || !guest.trim() || !table.trim() || !at || !Number.isInteger(+party) || +party < 1 || +party > 100
          }
          onClick={submit}
        >
          {word("Book table")}
        </button>
      </div></OriginEditor>}
      {!bookings.length && <small>{ui("No upcoming bookings.")}</small>}
      {bookings.map((b) => (
        <div key={b.id} className="rk-booking-row rk-row">
          <span>
            <strong>
              {ui("Table")} {b.tableKey} · {b.guest}
            </strong>
            <small>
              {new Date(b.startsAt).toLocaleString("en-PK", {
                timeZone: "Asia/Karachi",
                month: "short",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit"
              })}{" "}
              · {b.party} {ui("guests")}</small>
          </span>
          <div className="rk-row-actions"><button
            disabled={busy}
            onClick={() =>
              send(
                { action: "bookingState", id: b.id, state: b.state === "BOOKED" ? "SEATED" : "DONE" },
                b.state === "BOOKED" ? "Table seated." : "Table released."
              )
            }
          >
            {b.state === "BOOKED" ? ui("Seat guests") : ui("Release table")}
          </button>
          {b.state === "BOOKED" && (
            <button
              disabled={busy}
              onClick={e => ask(e.currentTarget, t("Cancel this booking?", "Yeh booking cancel karein?"),
                b.guest + " · " + word("Table") + " " + b.tableKey, t("Cancel booking","Booking khatam karein"),
                () => { void send({ action:"bookingState", id:b.id, state:"CANCELLED" }, "Booking cancelled."); })}
            >
              {ui("Cancel")}</button>
          )}</div>
        </div>
      ))}
    {confirmation}</>
  );
}
