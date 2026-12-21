"use client";

// ブラウザーの localStorage に保存する。サーバーには髪の写真も履歴も残さない。

import type { AchieveKind, AchieveLog } from "./achieve";
import { mark } from "./achieve";
import type { DayForecast } from "./forecast";
import type { HairProfile } from "./hpa";

const PROFILE = "hpa:profile";
const LAST_FORECAST = "hpa:lastForecast";
const HISTORY = "hpa:history";
const SCENARIO = "hpa:scenario";
const ACHIEVED = "hpa:achieved";
const TYPHOONS = "hpa:typhoons";
const FORECASTS = "hpa:forecasts";
const CARE = "hpa:care";
const BOARD = "hpa:board";
const BOARD_DRAFT = "hpa:boardDraft";
const WAKE = "hpa:wake";

export type LastForecast = {
  date: string;
  pressure: number;
  humidity: number;
  hairHpa: number;
  cared: boolean;
  advice: string;
  source: "adaption" | "formula";
  /** デモ天気の予報なら true（達成の記録に数えない） */
  demo?: boolean;
};

export type CheckRecord = {
  date: string;
  pressure: number;
  humidity: number;
  forecast: number;
  observed: number;
  observedFrizz: number;
  method: "youcam" | "self";
  offsetBefore: number;
  offsetAfter: number;
  /** その日の予報アドバイス（JSONL 書き出し用） */
  advice?: string;
};

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function readStr(key: string): string {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function writeStr(key: string, value: string) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {}
}

export const loadProfile = () => read<HairProfile>(PROFILE);
export const saveProfile = (p: HairProfile) => write(PROFILE, p);

export const loadLastForecast = () => read<LastForecast>(LAST_FORECAST);
export const saveLastForecast = (f: LastForecast) => write(LAST_FORECAST, f);

export const loadHistory = () => read<CheckRecord[]>(HISTORY) ?? [];
export const saveHistory = (h: CheckRecord[]) => write(HISTORY, h.slice(-60));

/** いつも起きる時間（"07:00"）。未設定なら空文字 */
export const loadWakeTime = () => readStr(WAKE);
export const saveWakeTime = (hhmm: string) => writeStr(WAKE, hhmm);

export const loadScenario = () => readStr(SCENARIO);
export const saveScenario = (id: string) => writeStr(SCENARIO, id);

export const loadAchieved = () => read<AchieveLog>(ACHIEVED) ?? {};
export function markAchieved(date: string, kind: AchieveKind): AchieveLog {
  const next = mark(loadAchieved(), date, kind);
  write(ACHIEVED, next);
  return next;
}

/** 髪台風の番号。台風の日を数え、同じ日は同じ番号にする。デモでは記録せず次の番号を返す */
export function typhoonNumber(date: string, save: boolean): number {
  const days = read<string[]>(TYPHOONS) ?? [];
  const i = days.indexOf(date);
  if (i >= 0) return i + 1;
  if (save) write(TYPHOONS, [...days, date]);
  return days.length + 1;
}

/** モデルの予報の保存。同じ髪質・同じ天気ならモデルを呼ばずにすぐ出す（新しい 40 件まで） */
export function loadCachedForecast(key: string): DayForecast | null {
  return read<Record<string, DayForecast>>(FORECASTS)?.[key] ?? null;
}
export function saveCachedForecast(key: string, day: DayForecast) {
  const all = read<Record<string, DayForecast>>(FORECASTS) ?? {};
  delete all[key];
  all[key] = day;
  write(FORECASTS, Object.fromEntries(Object.entries(all).slice(-40)));
}

/** 「対策をした」を押した日 */
export const loadCareDate = () => readStr(CARE);
export const saveCareDate = (date: string) => writeStr(CARE, date);

/** みんなのランキングに参加しているときの端末の番号・ニックネーム・匿名設定 */
export type BoardMe = { id: string; name: string; anonymous?: boolean };
export const loadBoardMe = () => read<BoardMe>(BOARD);
export const saveBoardMe = (me: BoardMe | null) => {
  try {
    if (me) localStorage.setItem(BOARD, JSON.stringify(me));
    else localStorage.removeItem(BOARD);
  } catch {}
};
/** 実際の天気での今日の結果（対策の分も入れる）。参加するときにこれを送る */
export type BoardDraft = { date: string; sky: number; hair: number; cared: boolean };
export const loadBoardDraft = () => read<BoardDraft>(BOARD_DRAFT);
export const saveBoardDraft = (d: BoardDraft) => write(BOARD_DRAFT, d);

