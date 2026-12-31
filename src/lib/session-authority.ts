type SessionIdentity = { sub: string; shopId: string; role: string };
type ActiveUser = { id: string; shopId: string; role: string; status: string };

export function sessionMatchesUser(session: SessionIdentity, user: ActiveUser | null): boolean {
  return Boolean(user && user.status === "ACTIVE" && user.id === session.sub &&
    user.shopId === session.shopId && user.role === session.role);
}

/** Only navigate to known local workspace pages after sign-in. */
export function loginDestination(next: string | null, redirectTo: unknown): string {
  const fallback = redirectTo === "/staff/dashboard" ? redirectTo : "/admin/dashboard";
  if (!next || !/^\/(admin|staff|settings)(?:\/[a-zA-Z0-9_-]+)*$/.test(next)) return fallback;
  if (fallback === "/staff/dashboard" && next.startsWith("/admin")) return fallback;
  return next;
}
