import { NextResponse } from "next/server";
import { warmupData } from "@/src/data/provider";
import { getSeries, STOCK_UNIVERSE } from "@/src/data/provider";
import { generateSignals } from "@/src/engines/signal";
import { detectPattern } from "@/src/engines/scanner";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { ticker: string } }) {
  await warmupData();
  const ticker = params.ticker.toUpperCase();
  const meta = STOCK_UNIVERSE.find((s) => s.ticker === ticker);
  const bars = getSeries(ticker).slice(-120);
  const pattern = detectPattern(ticker);
  const signal = generateSignals().find((s) => s.ticker === ticker) ?? null;
  return NextResponse.json({ ticker, name: meta?.name ?? ticker, theme: meta?.theme, bars, pattern, signal });
}
