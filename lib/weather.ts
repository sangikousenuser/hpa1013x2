// 天気データ（気圧・湿度）。Open-Meteo（無料・キー不要）を使う。

export type DayWeather = {
  date: string; // YYYY-MM-DD
  pressure: number; // 日中（8〜20時）の平均海面気圧 hPa
  humidity: number; // 日中の平均湿度 %
  minPressure: number;
  maxHumidity: number;
  /** 日中でいちばん湿度が高い時刻（時） */
  peakHour: number;
};

export type WeatherReport = {
  place: string;
  today: DayWeather;
  tomorrow: DayWeather;
  source: "open-meteo" | "demo";
  scenario?: DemoScenarioId;
};

export const DEMO_SCENARIOS = {
  typhoon: { label: "台風の日", peakHour: 14, today: { pressure: 968, humidity: 93 }, tomorrow: { pressure: 992, humidity: 85 } },
  tsuyu: { label: "梅雨の日", peakHour: 9, today: { pressure: 1003, humidity: 88 }, tomorrow: { pressure: 1006, humidity: 82 } },
  fuyubare: { label: "冬晴れ", peakHour: 8, today: { pressure: 1027, humidity: 34 }, tomorrow: { pressure: 1024, humidity: 40 } },
  yudachi: { label: "夏の夕立", peakHour: 16, today: { pressure: 1007, humidity: 78 }, tomorrow: { pressure: 1011, humidity: 70 } },
} as const;

export type DemoScenarioId = keyof typeof DEMO_SCENARIOS;

export function isScenario(v: string | null): v is DemoScenarioId {
  return v !== null && v in DEMO_SCENARIOS;
}

function isoDate(offsetDays: number, timeZone = "Asia/Tokyo"): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("sv-SE", { timeZone }).format(d);
}

export function demoReport(id: DemoScenarioId): WeatherReport {
  const s = DEMO_SCENARIOS[id];
  const day = (offset: number, w: { pressure: number; humidity: number }): DayWeather => ({
    date: isoDate(offset),
    pressure: w.pressure,
    humidity: w.humidity,
    minPressure: w.pressure - 3,
    maxHumidity: Math.min(100, w.humidity + 5),
    peakHour: s.peakHour,
  });
  return { place: `デモ：${s.label}`, today: day(0, s.today), tomorrow: day(1, s.tomorrow), source: "demo", scenario: id };
}

type OpenMeteoHourly = {
  hourly: { time: string[]; pressure_msl: number[]; relative_humidity_2m: number[] };
};

function openMeteoUrl(lat: string, lon: string, days: number) {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", lat);
  url.searchParams.set("longitude", lon);
  url.searchParams.set("hourly", "pressure_msl,relative_humidity_2m");
  url.searchParams.set("timezone", "Asia/Tokyo");
  url.searchParams.set("forecast_days", String(days));
  return url;
}

/** 1 時間ごとの値から、その日の日中（8〜20時）をまとめる */
export function summarizeDay(hourly: OpenMeteoHourly["hourly"], date: string): DayWeather {
  const { time, pressure_msl, relative_humidity_2m } = hourly;
  let idx = time
    .map((t, i) => ({ t, i }))
    .filter(({ t }) => t.startsWith(date) && Number(t.slice(11, 13)) >= 8 && Number(t.slice(11, 13)) <= 20)
    .map(({ i }) => i);
  if (idx.length === 0) idx = time.map((_, i) => i);
  const p = idx.map((i) => pressure_msl[i]).filter((v) => v != null);
  const h = idx.map((i) => relative_humidity_2m[i]).filter((v) => v != null);
  const avg = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
  const peak = idx.reduce((best, i) => ((relative_humidity_2m[i] ?? -1) > (relative_humidity_2m[best] ?? -1) ? i : best), idx[0] ?? 0);
  return {
    date,
    pressure: p.length ? Math.round(avg(p)) : 1013,
    humidity: h.length ? Math.round(avg(h)) : 50,
    minPressure: p.length ? Math.round(Math.min(...p)) : 1013,
    maxHumidity: h.length ? Math.round(Math.max(...h)) : 50,
    peakHour: time[peak] ? Number(time[peak].slice(11, 13)) : 12,
  };
}

export async function fetchWeather(lat: number, lon: number, place: string): Promise<WeatherReport> {
  const res = await fetch(openMeteoUrl(lat.toFixed(3), lon.toFixed(3), 2), { next: { revalidate: 1800 } });
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
  const { hourly } = (await res.json()) as OpenMeteoHourly;
  const days = [...new Set(hourly.time.map((t) => t.slice(0, 10)))].slice(0, 2);
  return { place, today: summarizeDay(hourly, days[0]), tomorrow: summarizeDay(hourly, days[1]), source: "open-meteo" };
}
