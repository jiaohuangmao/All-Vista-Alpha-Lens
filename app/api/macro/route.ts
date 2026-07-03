import { NextResponse } from "next/server";
import { buildMacroSnapshot } from "@/src/engines/macro";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(buildMacroSnapshot());
}
