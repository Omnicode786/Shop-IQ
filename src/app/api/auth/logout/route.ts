import { NextResponse } from "next/server";
import { destroySession } from "@/lib/auth";

export async function POST(request: Request) {
  const source = request.headers.get("sec-fetch-site");
  if (source === "cross-site" || source === "same-site") {
    return NextResponse.json({ error: "Use the sign out button in your workspace." }, { status: 403 });
  }
  await destroySession();
  if (request.headers.get("accept")?.includes("text/html")) {
    return new NextResponse(null, { status: 303, headers: { Location: "/login", "Cache-Control": "no-store" } });
  }
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
