import { NextResponse } from "next/server";
import { buildRotationSnapshot } from "@/src/engines/rotation";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(buildRotationSnapshot());
}
