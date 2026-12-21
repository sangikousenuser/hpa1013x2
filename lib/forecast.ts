// 1 日分の予報の形と、計算式だけで作る予報。サーバー（API）と画面の両方で使う。
// 画面は天気が届いたらまずこれで数値・メーター・警報を出し、モデルの対策文が届いたら差しかえる。

import { computeHairHpa, ruleAdvice, scoreOf, type Breakdown, type HairProfile, type Score, type Weather } from "./hpa.ts";

export type DayForecast = {
  date: string;
  weather: Weather;
  hairHpa: number;
  advice: string;
  source: "adaption" | "formula";
  model: string | null;
  breakdown: Breakdown;
  score: Score;
};

export function formulaDay(profile: HairProfile, day: Weather & { date: string }): DayForecast {
  const breakdown = computeHairHpa(profile, day);
  return {
    date: day.date,
    weather: { pressure: day.pressure, humidity: day.humidity },
    hairHpa: breakdown.hairHpa,
    advice: ruleAdvice(profile, day, breakdown),
    source: "formula",
    model: null,
    breakdown,
    score: scoreOf(day.pressure, breakdown.hairHpa),
  };
}

/** モデルの予報を保存して使い回すときの鍵。髪質と天気が同じなら同じ予報になる */
export function forecastKey(profile: HairProfile, day: Weather & { date: string }): string {
  return ["rh50-v1", profile.curlIndex, profile.frizzLevel, profile.thickness, profile.length, Math.round(profile.offset), day.date, day.pressure, day.humidity].join("|");
}
