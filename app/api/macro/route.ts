import { NextResponse } from "next/server";
import { warmupData } from "@/src/data/provider";
import { buildMacroSnapshot } from "@/src/engines/macro";

export const dynamic = "force-dynamic";

export async function GET() {
  await warmupData();
  return NextResponse.json(buildMacroSnapshot());
}
