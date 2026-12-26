import { NextRequest, NextResponse } from "next/server";
import { requireManager } from "../../../../lib/require-manager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireManager(req);
  if (auth.denied) return auth.denied;
  return NextResponse.json({ ok: true, email: auth.manager.email });
}