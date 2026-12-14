import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const TEXT = { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" };

export function GET() {
  const key = process.env.PI_DOMAIN_VALIDATION_KEY?.trim() ?? "";
  if (!key) {
    return new NextResponse("", { status: 404, headers: TEXT });
  }
  return new NextResponse(key, { status: 200, headers: TEXT });
}
