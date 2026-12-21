// 明日の髪の hPa から、朝に髪を直す時間と起きる時間を逆算する。

import { STANDARD_HPA, type Length } from "./hpa.ts";

export const DEFAULT_WAKE = "07:00";
/** 直す時間の上限（分） */
export const MAX_EXTRA = 45;

/** 長い髪ほど直すのに時間がかかる */
const LENGTH_FACTOR: Record<Length, number> = { ショート: 0.75, ミディアム: 1, セミロング: 1.25, ロング: 1.5 };

/** 1013 より 1 hPa 下がるごとに約 1 分。5 分きざみに丸める */
export function extraMinutes(hairHpa: number, length: Length = "ミディアム"): number {
  const gap = STANDARD_HPA - hairHpa;
  if (gap <= 0) return 0;
  const min = Math.round((gap * (LENGTH_FACTOR[length] ?? 1)) / 5) * 5;
  return Math.min(MAX_EXTRA, min);
}

/** "07:00" を 0 時からの分に。読めなければ既定の 7:00 */
function toMinutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) return toMinutes(DEFAULT_WAKE);
  return Number(m[1]) * 60 + Number(m[2]);
}

/** 0 時からの分を "6:40" に（日をまたいでも 0:00〜23:59 に戻す） */
export function formatClock(min: number): string {
  const day = 24 * 60;
  const m = ((min % day) + day) % day;
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
}

export type WakePlan = {
  /** いつも起きる時間（"7:00"） */
  usual: string;
  /** 明日起きる時間（"6:40"） */
  wakeAt: string;
  /** いつもより早く起きる分 */
  extra: number;
};

export function wakePlan(hairHpa: number, usualWake: string, length?: Length): WakePlan {
  const usual = toMinutes(usualWake);
  const extra = extraMinutes(hairHpa, length);
  return { usual: formatClock(usual), wakeAt: formatClock(usual - extra), extra };
}
