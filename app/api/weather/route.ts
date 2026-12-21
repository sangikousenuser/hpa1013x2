import { NextResponse, type NextRequest } from "next/server";
import { demoReport, fetchWeather, isScenario } from "@/lib/weather";

const TOKYO = { lat: 35.681, lon: 139.767, place: "東京" };

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const scenario = q.get("scenario");
  if (isScenario(scenario)) return NextResponse.json(demoReport(scenario));

  const lat = Number(q.get("lat"));
  const lon = Number(q.get("lon"));
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lon) && q.has("lat") && q.has("lon");
  const loc = hasCoords ? { lat, lon, place: q.get("place") || "現在地" } : TOKYO;

  try {
    return NextResponse.json(await fetchWeather(loc.lat, loc.lon, loc.place));
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "天気を取得できませんでした" }, { status: 502 });
  }
}
