import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { sessionMatchesUser } from "@/lib/session-authority";
import { SESSION_COOKIE_NAME, getExpiredSessionCookieOptions, getSessionCookieOptions, signSessionToken, verifySessionToken, type SessionPayload } from "@/lib/session";

export async function createSession(payload: SessionPayload) {
  const token = await signSessionToken(payload);
  (await cookies()).set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
  return token;
}

export async function destroySession() {
  (await cookies()).set(SESSION_COOKIE_NAME, "", getExpiredSessionCookieOptions());
}

export async function getSession(): Promise<SessionPayload | null> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  return token ? verifySessionToken(token) : null;
}

export async function getCurrentUser() {
  const session = await getSession();
  if (!session) return null;
  const user = await prisma.user.findUnique({ where: { id: session.sub }, include: { shop: true } });
  return sessionMatchesUser(session, user) ? user : null;
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) throw new Error("Unauthorized");
  return user;
}
