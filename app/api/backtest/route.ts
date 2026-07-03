import { NextResponse } from "next/server";
import { runPatternBacktests, runOptionsEV, optimizeWeights } from "@/src/engines/backtest";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    patterns: runPatternBacktests(),
    optionsEV: runOptionsEV(),
    weights: optimizeWeights(),
  });
}
