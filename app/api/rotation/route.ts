import { NextResponse } from "next/server";
import { warmupData } from "@/src/data/provider";
import { buildRotationSnapshot } from "@/src/engines/rotation";

export const dynamic = "force-dynamic";

export async function GET() {
  await warmupData();
  return NextResponse.json(buildRotationSnapshot());
}
