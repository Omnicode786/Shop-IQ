export function boundedInteger(raw: string, fallback: number, min: number, max: number): number {
  if (!raw.trim()) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? Math.min(Math.max(Math.floor(parsed), min), max) : fallback;
}

export type AiAvailability = { state: "available" | "busy" | "unavailable" };

export function publicAiAvailability(snapshot: { configured: boolean; keys: Array<{ status: string }> }): AiAvailability {
  if (!snapshot.configured) return { state: "unavailable" };
  return { state: snapshot.keys.some((key) => key.status === "available") ? "available" : "busy" };
}

export class AiCapacityError extends Error {
  constructor() {
    super("The assistant is temporarily busy. Please wait and try again.");
    this.name = "AiCapacityError";
  }
}

/** Process-local burst limiter for authenticated tenant IDs. Not a billing counter or a fleet-wide quota. */
export class TenantTurnLimiter {
  private windows = new Map<string, { expiresAt: number; count: number }>();

  take(shopId: string, limit: number, now = Date.now(), windowMs = 60_000, maxTenants = 1_000): boolean {
    const old = this.windows.get(shopId);
    if (old && old.expiresAt > now) {
      if (old.count >= limit) return false;
      old.count += 1;
      return true;
    }
    if (this.windows.size >= maxTenants) {
      for (const [id, entry] of this.windows) {
        if (entry.expiresAt <= now) this.windows.delete(id);
      }
      if (this.windows.size >= maxTenants) return false;
    }
    this.windows.set(shopId, { expiresAt: now + windowMs, count: 1 });
    return true;
  }
}

export const maxQuestionLength = 4_000;
