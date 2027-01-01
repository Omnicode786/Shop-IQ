"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CalendarDays, Check, ChevronLeft, ChevronRight, CircleOff, Clock, Plus, Users, X } from "lucide-react";
import { OriginPanel } from "@/components/workspace/workspace-motion";
import { useDisplayLanguage } from "@/components/workspace/display-language";
import { addDay, DAY_MS, intervalText, localDay, overlaps, parseLocal, weekDays, type RosterKind } from "@/lib/shifts/rules";
import "./shifts.css";

type Row = { id: string; staffId: string; name: string; kind: RosterKind; active: boolean;
  startsAt: string; endsAt: string; label: string | null; canCancel: boolean };
type Model = { weekStart: string; viewer: { id: string; manager: boolean };
  staff: { id: string; name: string }[]; truncated: boolean; rows: Row[] };

const displayDay = (d: string, format: "short" | "long" = "long") => new Intl.DateTimeFormat("en-GB", {
  weekday: format, day: "numeric", month: "short", timeZone: "Asia/Karachi"
}).format(parseLocal(d, "12:00"));
const dayNumber = (d: string) => Number(d.slice(-2));
const weekday = (d: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "Asia/Karachi" }).format(parseLocal(d, "12:00"));
function onDay(row: Row, day: string) {
  const startsAt = parseLocal(day, "00:00");
  return overlaps({ startsAt, endsAt: new Date(startsAt.getTime() + DAY_MS) },
    { startsAt: new Date(row.startsAt), endsAt: new Date(row.endsAt) });
}

export function ShiftRoster() {
  const {t:ui} = useDisplayLanguage();
  const { t } = useDisplayLanguage();
  const [day, setDay] = useState(() => localDay(new Date()));
  const days = useMemo(() => weekDays(day), [day]);
  const first = days[0];
  const [data, setData] = useState<Model | null>(null);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState("");
  const [notice, setNotice] = useState("");
  const [edit, setEdit] = useState(false);
  const editSource = useRef<HTMLButtonElement>(null);
  const [kind, setKind] = useState<RosterKind>("SHIFT");
  const [staffId, setStaffId] = useState("");
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("17:00");
  const [overnight, setOvernight] = useState(false);
  const [wholeDay, setWholeDay] = useState(false);
  const [label, setLabel] = useState("");
  const [saving, setSaving] = useState(false);
  const [remove, setRemove] = useState("");
  const attempt = useRef<{ fingerprint: string; key: string }>();
  const busy = useRef(false);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    setProblem("");
    fetch("/api/shifts?week=" + first, { cache:"no-store", signal:ctrl.signal })
      .then(async r => {
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Unable to load the roster.");
        return r.json() as Promise<Model>;
      })
      .then(m => { if (!ctrl.signal.aborted) { setData(m); setLoading(false); } })
      .catch(e => { if (!ctrl.signal.aborted) { setProblem(e.message); setLoading(false); setData(null); } });
    return () => ctrl.abort();
  }, [first, revision]);

  const model = data?.weekStart === first ? data : null;
  const manager = model?.viewer.manager ?? false;
  const rows = (model?.rows ?? []).filter(row => onDay(row, day));
  const today = localDay(new Date());
  const count = (date: string) => (model?.rows ?? []).filter(row => row.kind === "SHIFT" && onDay(row,date)).length;

  function move(next: string) {
    setDay(next); setEdit(false); setRemove(""); setProblem(""); setNotice(""); 
  }

  function startEdit() {
    const next = manager ? "SHIFT" : "UNAVAILABLE";
    setKind(next); setWholeDay(next === "UNAVAILABLE"); setOvernight(false);
    setStaffId(manager ? model?.staff[0]?.id || "" : model?.viewer.id || "");
    setStart("09:00"); setEnd("17:00"); setLabel(""); setEdit(!edit); setRemove("");
    setProblem(""); setNotice("");
  }

  async function send(payload: object, success: string) {
    if (busy.current) return;
    busy.current = true; setSaving(true); setProblem(""); setNotice("");
    try {
      const r = await fetch("/api/shifts", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(payload) });
      const result = await r.json();
      if (!r.ok) throw new Error(result.error || "Unable to save. Retry this change.");
      setNotice(result.cancelled && "action" in payload && payload.action === "add" ? "This earlier entry was already cancelled." : success);
      setEdit(false); setRemove(""); setRevision(x=>x+1);
      attempt.current = undefined;
    } catch(e) { setProblem(e instanceof Error ? e.message : "Unable to save. Retry this change."); }
    finally { busy.current = false; setSaving(false); }
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    const details = { action:"add", staffId, kind, day, start, end, overnight, wholeDay,
      ...(kind === "SHIFT" && label.trim() ? { label:label.trim() } : {}) };
    const fingerprint = JSON.stringify(details);
    if (attempt.current?.fingerprint !== fingerprint) attempt.current = { fingerprint, key:crypto.randomUUID() };
    await send({ ...details, requestKey:attempt.current.key },
      kind === "SHIFT" ? "Shift added." : "Unavailable time saved.");
  }

  return <section className="roster">
    <div className="roster-title">
      <div><span className="roster-kicker"><CalendarDays size={15} aria-hidden="true"/> {t("Work week","Kaam ka hafta")}</span><h1>{manager ? t("Team shifts","Team ki shifts") : t("My shifts","Meri shifts")}</h1>
        <p>{t("Pakistan time (PKT)","Pakistan ka waqt (PKT)")}</p></div>
      {model && <button type="button" className="roster-primary" ref={editSource} aria-controls="shift-editor" aria-expanded={edit} onClick={startEdit} disabled={saving || loading}>
        {edit ? <X size={18}/> : <Plus size={18}/>} {edit ? t("Close","Band") : manager ? t("Add entry","Shift banayein") : t("Mark unavailable","Chhutti ka waqt")}</button>}
    </div>
    <div className="roster-week surface-card">
      <div className="roster-switch">
        <button type="button" aria-label={ui("Previous week")} onClick={() => move(addDay(first,-7))} disabled={saving}><ChevronLeft size={20}/></button>
        <div><b>{displayDay(first,"short")} – {displayDay(days[6],"short")}</b><button type="button" className="roster-today" onClick={() => move(today)} disabled={saving}>{t("Today","Aaj")}</button></div>
        <button type="button" aria-label={ui("Next week")} onClick={() => move(addDay(first,7))} disabled={saving}><ChevronRight size={20}/></button>
      </div>
      <div className="roster-days" aria-label={ui("Select day")}>
        {days.map(d => <button key={d} type="button" data-day={d} aria-label={displayDay(d)} aria-pressed={day===d} disabled={saving} onClick={() => move(d)}>
          <span>{weekday(d)}</span><strong>{dayNumber(d)}</strong><span className="roster-count">{model ? count(d) : "–"}</span></button>)}
      </div>
    </div>

    {notice && <p className="roster-ok" role="status"><Check size={18}/>{ui(notice)}</p>}
    {problem && <p className="roster-error" role="alert">{ui(problem)}</p>}

    {model && <OriginPanel id="shift-editor" source={editSource} open={edit} onClose={() => {if(!saving)setEdit(false);}}><form className="roster-form surface-card" onSubmit={add}>
      <div className="roster-form-header"><h2>{displayDay(day)}</h2><button type="button" aria-label={ui("Close editor")} onClick={() => setEdit(false)} disabled={saving}><X size={20}/></button></div>
      {manager && <div className="roster-kind" aria-label={ui("Entry type")}>
        <button type="button" aria-pressed={kind==="SHIFT"} onClick={() => {setKind("SHIFT");setWholeDay(false);}} disabled={saving}><Clock size={17}/>{t("Shift","Shift")}</button>
        <button type="button" aria-pressed={kind==="UNAVAILABLE"} onClick={() => {setKind("UNAVAILABLE");setWholeDay(true);setOvernight(false);}} disabled={saving}><CircleOff size={17}/>{t("Unavailable","Chhutti")}</button>
      </div>}
      {manager && <label>{t("Team member","Team member")}<select value={staffId} required onChange={e=>setStaffId(e.target.value)} disabled={saving}>
        <option value="" disabled>{t("Choose a name","Naam chunein")}</option>{model.staff.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
      {manager && !model.staff.length && <p><Link href="/admin/staff">{t("Add a team member first","Pehle team member add karein")}</Link></p>}
      {kind==="UNAVAILABLE" && <label className="roster-check"><input type="checkbox" checked={wholeDay} onChange={e=>setWholeDay(e.target.checked)} disabled={saving}/>{t("Whole day","Poora din")}</label>}
      {!wholeDay && <>
        <div className="roster-times">
          <label>{t("Starts","Shuru")}<input type="time" value={start} required onChange={e=>setStart(e.target.value)} disabled={saving}/></label>
          <label>{t("Ends","Khatam")}<input type="time" value={end} required onChange={e=>setEnd(e.target.value)} disabled={saving}/></label>
        </div>
        <label className="roster-check"><input type="checkbox" checked={overnight} onChange={e=>setOvernight(e.target.checked)} disabled={saving}/>{t("Ends the next day","Agley din khatam")}</label>
      </>}
      {kind==="SHIFT"&&<details className="roster-extra"><summary>{t("Add a role (optional)","Zimmedari add karein")}</summary><label>{t("Role on this shift","Shift ki zimmedari")}<input maxLength={48} value={label} placeholder={t("e.g. Counter or kitchen","Misal counter ya kitchen")} onChange={e=>setLabel(e.target.value)} disabled={saving}/></label></details>}
      <button type="submit" className="roster-primary" disabled={saving || !staffId}>{saving ? t("Saving…","Save ho raha hai…") : t("Save entry","Save karein")}</button>
    </form></OriginPanel>}

    <div className="roster-day-head"><h2>{displayDay(day)} {day===today && <small>{t("Today","Aaj")}</small>}</h2>{model && <span><Users size={16} aria-hidden="true"/>{count(day)} {t("shifts","shifts")}</span>}</div>
    {loading ? <div className="roster-empty" role="status">{t("Opening schedule…","Schedule khul raha hai…")}</div> : !model ? <div className="roster-empty"><button className="roster-outlined" onClick={()=>setRevision(n=>n+1)}>{t("Try again","Dobara koshish")}</button></div> : <>
      {model.truncated && <p role="status">{t("Not all entries could be displayed.","Tamam entries nahi dikh sakin.")}</p>}
      {rows.length===0 ? <div className="roster-empty"><CalendarDays size={29} aria-hidden="true"/><strong>{t("Nothing scheduled","Koi shift nahi")}</strong><span>{manager ? t("Add a shift or unavailable time.","Shift ya chutti ka waqt add karein.") : t("Your manager adds shifts here.","Manager yahan shifts add karega.")}</span></div> :
        <div className="roster-list">{rows.map(r=><article key={r.id} className="roster-row" data-kind={r.kind}>
          <div className="roster-glyph">{r.kind==="SHIFT" ? <Clock size={21} aria-hidden="true"/> : <CircleOff size={21} aria-hidden="true"/>}</div>
          <div className="roster-row-body"><h3>{manager ? r.name : t("You","Aap")}{!r.active&&<span className="roster-inactive">{ui("Inactive")}</span>}</h3>
            <strong>{intervalText(r.startsAt,r.endsAt)}</strong><p>{r.kind==="UNAVAILABLE"?t("Unavailable","Chhutti"):r.label||t("Shift","Shift")}{localDay(new Date(r.startsAt))!==day&&t(" · From previous day"," · Pichlay din se")}</p></div>
          {r.canCancel&&<div className="roster-remove">{remove===r.id?<><button type="button" onClick={()=>send({action:"cancel",id:r.id},"Entry removed.")} disabled={saving} className="roster-danger">{t("Confirm remove","Hata dein")}</button><button type="button" onClick={()=>setRemove("")} disabled={saving}>{t("Keep","Rehne dein")}</button></>:<button type="button" className="roster-outlined" onClick={()=>setRemove(r.id)} disabled={saving} aria-label={ui("Remove ")+r.name+" "+intervalText(r.startsAt,r.endsAt)}>{t("Remove","Hatayein")}</button>}</div>}
        </article>)}</div>}
    </>}
  </section>;
}
