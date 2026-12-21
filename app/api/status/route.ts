import { NextResponse } from "next/server";
import { activeModelName, isConfigured } from "@/lib/adaption";

/** どの外部 API が使える状態かをフロントに知らせる（キーの中身は返さない） */
export async function GET() {
  return NextResponse.json({
    youcam: Boolean(process.env.YOUCAM_API_KEY),
    adaption: isConfigured(),
    model: activeModelName(),
  });
}
