import { NextResponse } from "next/server";
import { warmupData } from "@/src/data/provider";
import { generateSignals } from "@/src/engines/signal";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  await warmupData();
  const { searchParams } = new URL(req.url);
  const market = searchParams.get("market");
  const direction = searchParams.get("direction");
  const minScore = Number(searchParams.get("minScore") ?? 0);
  let signals = generateSignals();
  if (market) signals = signals.filter((s) => s.market === market);
  if (direction) signals = signals.filter((s) => s.direction === direction);
  if (minScore) signals = signals.filter((s) => s.compositeScore >= minScore);
  return NextResponse.json(signals);
}
