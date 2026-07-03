import { NextResponse } from "next/server";
import { warmupData } from "@/src/data/provider";
import { liveStatus } from "@/src/data/live";

export const dynamic = "force-dynamic";

export async function GET() {
  await warmupData();
  return NextResponse.json(liveStatus());
}
