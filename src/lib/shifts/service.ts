import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DAY_MS, localDay, mayWrite, rosterInterval, rosterManager, RosterError, weekStart, type RosterActor, type RosterCommand, type RosterKind } from "./rules";

const visibleStaff = { id: true, name: true, role: true, status: true } as const;
const entry = { id: true, staffId: true, kind: true, startsAt: true, endsAt: true, label: true } as const;
const normalize = (kind: string): RosterKind => kind === "SHIFT" ? "SHIFT" : "UNAVAILABLE";

export async function weekRoster(actor: RosterActor, day: string) {
  const startsAt = weekStart(day);
  const endsAt = new Date(startsAt.getTime() + 7 * DAY_MS);
  const manager = rosterManager(actor.role);
  return prisma.$transaction(async tx => {
    const rows = await tx.staffRoster.findMany({
      where: { shopId: actor.shopId, cancelledAt: null, ...(manager ? {} : { staffId: actor.id }),
        startsAt: { lt: endsAt }, endsAt: { gt: startsAt } },
      select: { ...entry, staff: { select: visibleStaff } },
      orderBy: [{ startsAt:"asc" }, { id:"asc" }], take: 1001
    });
    const staff = manager ? await tx.user.findMany({
      where: { shopId: actor.shopId, status: "ACTIVE" },
      select: visibleStaff, orderBy: [{ name: "asc" }, { id: "asc" }], take: 500
    }) : [];
    return {
      weekStart: localDay(startsAt),
      viewer: { id: actor.id, manager },
      staff: staff.filter(s => mayWrite(actor, s, "SHIFT")).map(s => ({ id: s.id, name: s.name })),
      truncated: rows.length > 1000,
      rows: rows.slice(0, 1000).map(r => ({
        id: r.id, staffId: r.staffId, name: r.staff.name, active: r.staff.status === "ACTIVE",
        kind: normalize(r.kind), startsAt: r.startsAt.toISOString(), endsAt: r.endsAt.toISOString(), label: r.label,
        canCancel: mayWrite(actor, r.staff, normalize(r.kind))
      }))
    };
  }, { isolationLevel: "RepeatableRead" });
}

type Tx = Prisma.TransactionClient;

// Every edit is serialized on one shop-specific roster lock. Check actor AND target
// under row lock so stale access after a suspension/role change cannot mutate the roster.
async function currentActor(tx: Tx, actor: RosterActor, staffId: string) {
  const people = await tx.$queryRaw<Array<{ id: string; role: RosterActor["role"]; status: string }>>`
    SELECT "id","role","status" FROM "User" WHERE "shopId"=${actor.shopId}
    AND "id" IN (${Prisma.join([...new Set([actor.id, staffId])].sort())}) ORDER BY "id" FOR UPDATE
  `;
  const self = people.find(p => p.id === actor.id);
  if (!self || self.status !== "ACTIVE" || self.role !== actor.role) throw new RosterError("Sign in again before changing shifts.", 403);
  const target = people.find(p => p.id === staffId);
  if (!target) throw new RosterError("Team member not found.", 404);
  return target;
}

export async function editRoster(actor: RosterActor, input: RosterCommand) {
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${actor.shopId + ":roster"}, 0))`;
    if (input.action === "cancel") {
      const row = await tx.staffRoster.findFirst({ where: { id: input.id, shopId: actor.shopId } });
      if (!row || (!rosterManager(actor.role) && row.staffId !== actor.id)) throw new RosterError("Entry not found.", 404);
      const target = await currentActor(tx, actor, row.staffId);
      if (!mayWrite(actor, target, normalize(row.kind))) throw new RosterError("You cannot cancel this entry.", 403);
      if (row.cancelledAt) return { id: row.id, cancelled: true };
      await tx.staffRoster.update({ where: { id: row.id }, data: { cancelledAt: new Date() } });
      await tx.activityLog.create({ data: { shopId: actor.shopId, userId: actor.id, type: "ROSTER_CANCELLED", title: "Roster entry cancelled" } });
      return { id: row.id, cancelled: true };
    }

    const target = await currentActor(tx, actor, input.staffId);
    if (!mayWrite(actor, target, input.kind)) throw new RosterError("You cannot make this change.", 403);
    if (target.status !== "ACTIVE") throw new RosterError("This team member is inactive.", 409);
    const span = rosterInterval(input.day, input.start, input.end, input.overnight, input.wholeDay);
    const label = input.kind === "SHIFT" ? input.label || null : null; // never capture private absence reasons
    const prior = await tx.staffRoster.findUnique({ where: { shopId_requestKey: { shopId: actor.shopId, requestKey: input.requestKey } } });
    if (prior) {
      if (prior.staffId !== target.id || prior.kind !== input.kind || prior.createdBy !== actor.id ||
          prior.label !== label || prior.startsAt.getTime() !== span.startsAt.getTime() ||
          prior.endsAt.getTime() !== span.endsAt.getTime()) throw new RosterError("That request was already used. Refresh the roster.", 409);
      return { id: prior.id, cancelled: prior.cancelledAt !== null };
    }
    const conflict = await tx.staffRoster.findFirst({ where: { shopId: actor.shopId, staffId: target.id,
      cancelledAt: null, startsAt: { lt: span.endsAt }, endsAt: { gt: span.startsAt } }, select: { kind: true } });
    if (conflict) throw new RosterError(
      conflict.kind === "UNAVAILABLE" ? "This time is marked unavailable." :
        input.kind === "UNAVAILABLE" ? "There is already a shift. Arrange a change with a manager first." : "This team member already has a shift at that time.", 409);
    const saved = await tx.staffRoster.create({ data: { shopId: actor.shopId, staffId: target.id,
      requestKey: input.requestKey, kind: input.kind, label, ...span, createdBy: actor.id }, select: { id: true } });
    await tx.activityLog.create({ data: { shopId: actor.shopId, userId: actor.id,
      type: "ROSTER_ADDED", title: input.kind === "SHIFT" ? "Shift scheduled" : "Availability updated" } });
    return { id: saved.id, cancelled: false };
  }, { timeout: 8000 });
}
