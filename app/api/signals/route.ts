import { NextResponse } from "next/server";
import { warmupData } from "@/src/data/provider";
import { generateSignalsWithPool } from "@/src/engines/signal";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  await warmupData();
  const { searchParams } = new URL(req.url);
  const market = searchParams.get("market");
  const direction = searchParams.get("direction");
  const minScore = Number(searchParams.get("minScore") ?? 0);
  const includePool = searchParams.get("includePool") === "1";
  const { signals: all, watchPool } = generateSignalsWithPool();
  let signals = all;
  if (market) signals = signals.filter((s) => s.market === market);
  if (direction) signals = signals.filter((s) => s.direction === direction);
  if (minScore) signals = signals.filter((s) => s.compositeScore >= minScore);
  if (includePool) {
    let pool = watchPool;
    if (market) pool = pool.filter((w) => w.market === market);
    if (direction) pool = pool.filter((w) => w.direction === direction);
    return NextResponse.json({ signals, watchPool: pool });
  }
  return NextResponse.json(signals);
}
