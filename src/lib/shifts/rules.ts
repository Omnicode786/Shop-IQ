import { z } from "zod";

export const ROSTER_ZONE = "Asia/Karachi";
export const DAY_MS = 86400000;
export const MAX_SHIFT_MS = DAY_MS;

export class RosterError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export type RosterKind = "SHIFT" | "UNAVAILABLE";
export type RosterRole = "ADMIN" | "MANAGER" | "STAFF";
export type RosterActor = { id: string; shopId: string; role: RosterRole };
type Target = { id: string; role: RosterRole };

export function rosterManager(role: RosterRole) {
  return role === "ADMIN" || role === "MANAGER";
}

export function mayWrite(actor: RosterActor, target: Target, kind: RosterKind) {
  if (actor.id === target.id) return kind === "UNAVAILABLE" || rosterManager(actor.role);
  return actor.role === "ADMIN" || (actor.role === "MANAGER" && target.role === "STAFF");
}

// A fixed +05:00 civil clock is used for modern Pakistan schedules, never
// the server's timezone. All boundaries are stored as UTC timestamps.
export function localDay(date: Date) {
  return new Date(date.getTime() + 18000000).toISOString().slice(0, 10);
}

export function parseLocal(day: string, time: string) {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(day) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))
    throw new RosterError("Choose a valid date and time.");
  const base = new Date(day + "T" + time + ":00.000Z");
  if (!Number.isFinite(base.getTime()) || base.toISOString().slice(0, 16) !== day + "T" + time)
    throw new RosterError("Choose a valid date and time.");
  return new Date(base.getTime() - 18000000);
}

export function weekStart(day: string) {
  const d = parseLocal(day, "00:00");
  const local = new Date(d.getTime() + 18000000);
  return new Date(d.getTime() - ((local.getUTCDay() + 6) % 7) * DAY_MS);
}

export function addDay(day: string, count: number) {
  return localDay(new Date(parseLocal(day,"00:00").getTime() + count * DAY_MS));
}

export function weekDays(day: string) {
  const first = localDay(weekStart(day));
  return Array.from({ length: 7 }, (_, i) => addDay(first, i));
}

export type Interval = { startsAt: Date; endsAt: Date };
export function rosterInterval(day: string, start: string, end: string, overnight: boolean, wholeDay: boolean): Interval {
  if (wholeDay) {
    const startsAt = parseLocal(day, "00:00");
    return { startsAt, endsAt: new Date(startsAt.getTime() + DAY_MS) };
  }
  const startsAt = parseLocal(day, start);
  const endsAt = parseLocal(overnight ? addDay(day, 1) : day, end);
  const duration = endsAt.getTime() - startsAt.getTime();
  if (duration <= 0 || duration > MAX_SHIFT_MS)
    throw new RosterError("End time must be after start time. Use Next day for an overnight shift.");
  return { startsAt, endsAt };
}

export function overlaps(a: Interval, b: Interval) {
  return a.startsAt < b.endsAt && a.endsAt > b.startsAt;
}

const staffId = z.string().min(1).max(120);
const add = z.object({
  action: z.literal("add"),
  staffId,
  requestKey: z.string().uuid(),
  kind: z.enum(["SHIFT", "UNAVAILABLE"]),
  day: z.string(),
  start: z.string(),
  end: z.string(),
  overnight: z.boolean().default(false),
  wholeDay: z.boolean().default(false),
  label: z.string().trim().max(48).optional()
}).strict().refine(row => row.kind !== "SHIFT" || !row.wholeDay, { message: "Choose shift hours." });

const cancel = z.object({
  action: z.literal("cancel"),
  id: z.string().min(1).max(120)
}).strict();
export const rosterCommand = z.union([add, cancel]);
export type RosterCommand = z.infer<typeof rosterCommand>;

export function clockTime(iso: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: ROSTER_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).format(new Date(iso));
}

export function intervalText(start: string, end: string) {
  const overnight = localDay(new Date(start)) !== localDay(new Date(end));
  return clockTime(start) + " – " + clockTime(end) + (overnight ? " (+1 day)" : "");
}
