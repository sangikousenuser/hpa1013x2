"use client";

import { normalizePhoto } from "./image";
import type { HairAnalysis, Progress } from "./youcam";

export type AnalyzeResult = { ok: true; analysis: HairAnalysis } | { ok: false; error: string; hint?: string; code?: string };
export type { Progress };

/** 「今夜の髪」用：広がりだけを判定する */
export async function analyzeFrizzOnServer(
  photos: { front: File; right: File; left: File },
  onProgress: (p: Progress) => void = () => {},
): Promise<{ ok: true; frizz: HairAnalysis["frizz"] } | { ok: false; error: string; hint?: string }> {
  const r = await post(photos, onProgress, "frizz");
  return r.ok ? { ok: true, frizz: r.data.frizz } : r;
}

/**
 * 写真を送って分析する。サーバーが流す進み具合を onProgress に渡す。
 * 写真は 960×1280 にそろえてから送る（カメラで撮った写真はもうそろっている）。
 */
export async function analyzeOnServer(
  photos: { front: File; right: File; left: File; wide?: File },
  onProgress: (p: Progress) => void = () => {},
): Promise<AnalyzeResult> {
  const r = await post(photos, onProgress, "full");
  return r.ok ? { ok: true, analysis: r.data.analysis } : r;
}

type Posted = { ok: true; data: { analysis: HairAnalysis; frizz: HairAnalysis["frizz"] } } | { ok: false; error: string; hint?: string; code?: string };

async function post(photos: Record<string, File | undefined>, onProgress: (p: Progress) => void, mode: "full" | "frizz"): Promise<Posted> {
  const form = new FormData();
  form.append("mode", mode);
  const entries = Object.entries(photos).filter((e): e is [string, File] => Boolean(e[1]));
  const normalized = await Promise.all(entries.map(async ([key, file]) => [key, await normalizePhoto(file, key)] as const));
  for (const [key, file] of normalized) form.append(key, file);
  const res = await fetch("/api/hair/analyze", { method: "POST", body: form });
  if (!res.ok || !res.body) {
    const json = await res.json().catch(() => ({ error: "分析に失敗しました" }));
    return { ok: false, error: json.error, hint: json.hint, code: json.code };
  }

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      const msg = JSON.parse(line);
      if (msg.type === "progress") onProgress(msg as Progress);
      if (msg.type === "result") return { ok: true, data: msg };
      if (msg.type === "error") return { ok: false, error: msg.error, hint: msg.hint, code: msg.code };
    }
  }
  return { ok: false, error: "分析の途中で通信が切れました" };
}

export type ApiStatus = { youcam: boolean; adaption: boolean; model: string | null };

export async function fetchStatus(): Promise<ApiStatus> {
  const res = await fetch("/api/status");
  return res.json();
}
