import { isIP } from "node:net";
import { forecastWithAdaption, toModelInput } from "../../../lib/adaption.ts";
import { formulaDay, type DayForecast } from "../../../lib/forecast.ts";
import type { HairProfile, Weather } from "../../../lib/hpa.ts";

type Body = { profile: HairProfile; day: Weather & { date: string } };

function inRange(n: unknown, min: number, max: number) {
  return typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
}

function validBody(value: unknown): value is Body {
  if (!value || typeof value !== "object") return false;
  const { profile: p, day: d } = value as Partial<Body>;
  if (!p || !d || typeof d.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return false;
  const date = new Date(d.date);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === d.date
    && Number.isInteger(p.curlIndex) && inRange(p.curlIndex, 0, 8)
    && Number.isInteger(p.frizzLevel) && inRange(p.frizzLevel, 0, 3)
    && ["細い", "普通", "太い"].includes(p.thickness)
    && ["ショート", "ミディアム", "セミロング", "ロング"].includes(p.length)
    && inRange(p.offset, -100, 100)
    && inRange(d.humidity, 0, 100) && inRange(d.pressure, 850, 1100);
}

// サーバーのプロセスごとに、最初のリクエストから 10 分間を数える。
const windows = new Map<string, { count: number; until: number }>();
const interval = 10 * 60_000;
let nextCleanup = 0;

function retryAfter(headers: Headers) {
  const now = Date.now();
  if (now >= nextCleanup) {
    for (const [ip, entry] of windows) if (entry.until <= now) windows.delete(ip);
    nextCleanup = now + interval;
  }
  // 直前のプロキシが付けた接続元を使う。転送情報がないローカル環境では共通枠にする。
  const address = headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || headers.get("x-real-ip") || "";
  const ip = isIP(address) ? address : "local";
  const entry = windows.get(ip);
  if (!entry || entry.until <= now) {
    windows.set(ip, { count: 1, until: now + interval });
    return 0;
  }
  if (entry.count >= 20) return Math.ceil((entry.until - now) / 1000);
  entry.count++;
  return 0;
}

export async function POST(req: Request) {
  const wait = retryAfter(req.headers);
  if (wait) {
    return Response.json(
      { error: "予報のリクエストが多いため、しばらく待ってからお試しください。" },
      { status: 429, headers: { "Retry-After": String(wait) } },
    );
  }
  const body: unknown = await req.json().catch(() => null);
  if (!validBody(body)) {
    return Response.json({ error: "髪質、日付、湿度、気圧を確認してください。" }, { status: 400 });
  }
  const base = formulaDay(body.profile, body.day);
  const model = await forecastWithAdaption(toModelInput(body.profile, body.day, base.hairHpa, base.breakdown.frizzBase));
  // 学習時の気圧の影響が戻らないよう、数値は計算式で決め、モデルからは対策文を使う。
  const day: DayForecast = model
    ? { ...base, advice: model.advice, source: "adaption", model: model.model }
    : base;
  return Response.json({ day });
}
