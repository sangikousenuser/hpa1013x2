// 頭をゆっくり左右に振るあいだに、正面・右・左のそれぞれで一番よい場面を選ぶ（GuidedCamera から使う）。
// 撮っている間は場面（映像のコマ）を覚えておくだけにして、写真への切り出しは終わってからまとめてする。

import type { Pose } from "./headPose.ts";

export type Zone = "front" | "right" | "left";
export const ZONES: Zone[] = ["front", "right", "left"];

// 角度の目安（度）。YouCam は正面 10° 以内・横 15° より大きくを求める。
// 横を深く向けすぎると片目が隠れて顔検出や YouCam の角度判定が落ちやすいので、35〜45° 付近を狙う
export const FRONT_MAX = 7;
export const SIDE_MIN = 26;
export const SIDE_MAX = 58;
/** 横顔はこの角度がいちばん安定する（YouCam が顔と髪の両方を読みやすい角度） */
const SIDE_BEST = 38;

/** 本人の右へ向いた角度（右が正）。本人の右を向くと yaw は負 */
export const towardRight = (p: Pose) => -p.yaw;

/** 今の向きがどの写真に使えるか。どれでもなければ null */
export function zoneOf(p: Pose): Zone | null {
  const r = towardRight(p);
  if (Math.abs(r) <= FRONT_MAX) return "front";
  if (r >= SIDE_MIN && r <= SIDE_MAX) return "right";
  if (-r >= SIDE_MIN && -r <= SIDE_MAX) return "left";
  return null;
}

/**
 * 場面のよさ（大きいほどよい）。目標の角度からのずれと、動きの速さ（ぶれ）で減点する。
 * speed は 1 秒あたりの向きの変化（度）。振り返すときの止まる瞬間がいちばん高くなる
 */
export function frameScore(zone: Zone, p: Pose, speed: number): number {
  const angle = zone === "front" ? Math.abs(p.yaw) + 0.3 * Math.abs(p.roll) : Math.abs(Math.abs(p.yaw) - SIDE_BEST);
  const tilt = zone === "front" ? 0 : 0.2 * Math.abs(p.pitch);
  return -(angle + tilt + 0.15 * speed);
}

/**
 * 全部そろったら終える。ただ横顔は振り返す瞬間がいちばんよいので、
 * 最後の向きを見つけた直後には終えず、正面の方へ戻りはじめるか少し待ってから終える
 */
export function sweepDone(found: Partial<Record<Zone, number>>, now: number, p: Pose | null, waitMs = 1200): boolean {
  if (!ZONES.every((z) => found[z] !== undefined)) return false;
  const last = Math.max(...ZONES.map((z) => found[z]!));
  return now - last > waitMs || (p !== null && Math.abs(p.yaw) < 25 && now - last > 300);
}
