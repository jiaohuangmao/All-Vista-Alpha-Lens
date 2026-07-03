import { NextResponse } from "next/server";
import { weeklyOptionsSignals } from "@/src/engines/signal";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(weeklyOptionsSignals());
}
