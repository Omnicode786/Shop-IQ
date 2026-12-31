import { NextResponse } from "next/server";
import { apiError, unauthorized } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth";
import { localDay, rosterCommand, RosterError } from "@/lib/shifts/rules";
import { editRoster, weekRoster } from "@/lib/shifts/service";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
function fail(error: unknown) {
  if (error instanceof RosterError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
  return apiError(error, "Unable to update the roster. Please retry.");
}
export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    const day = new URL(request.url).searchParams.get("week") ?? localDay(new Date());
    return NextResponse.json(await weekRoster(user, day), { headers });
  } catch (e) { return fail(e); }
}
export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    return NextResponse.json(await editRoster(user, rosterCommand.parse(await request.json())), { headers });
  } catch (e) { return fail(e); }
}
