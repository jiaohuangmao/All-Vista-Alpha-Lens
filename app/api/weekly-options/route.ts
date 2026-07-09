import { NextResponse } from "next/server";
import { warmupData } from "@/src/data/provider";
import { weeklyOptionsSignals } from "@/src/engines/signal";

export const dynamic = "force-dynamic";

export async function GET() {
  await warmupData();
  return NextResponse.json(weeklyOptionsSignals());
}
